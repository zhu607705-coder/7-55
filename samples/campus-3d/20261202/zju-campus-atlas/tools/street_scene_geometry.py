"""Read the atlas GLB in metres, including transformed wings and instanced vegetation.

Offline survey tooling only. Uses numpy and embreex. The browser reads the resulting
street stations and renders its normal Three.js scene.
"""
import json
import re
import struct
from collections import defaultdict
from pathlib import Path

import numpy as np
from embreex.mesh_construction import TriangleMesh
from embreex.rtcore_scene import EmbreeScene


def rotation(quats):
    """glTF unit quaternions in xyzw order, including batches of tree instances."""
    x, y, z, w = np.moveaxis(np.asarray(quats), -1, 0)
    return np.stack((1-2*(y*y+z*z), 2*(x*y-z*w), 2*(x*z+y*w),
                     2*(x*y+z*w), 1-2*(x*x+z*z), 2*(y*z-x*w),
                     2*(x*z-y*w), 2*(y*z+x*w), 1-2*(x*x+y*y)), axis=-1).reshape(x.shape+(3,3))


class AtlasGeometry:
    def __init__(self, path):
        raw = Path(path).read_bytes()
        length = struct.unpack_from('<I', raw, 12)[0]
        doc = json.loads(raw[20:20+length])
        buffer = memoryview(raw)[28+length:]
        self.names = []
        self.parts = defaultdict(list)
        self.bounds = {}
        self.codes = {}
        self.strips = []
        self.tree = EmbreeScene()
        self.scene = doc['nodes'][doc['scenes'][0]['nodes'][0]]['extras']['atlasBuild']

        def array(i):
            accessor = doc['accessors'][i]
            view = doc['bufferViews'][accessor['bufferView']]
            dtype = np.dtype({5121:'u1',5123:'<u2',5125:'<u4',5126:'<f4'}[accessor['componentType']])
            dims = {'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4}[accessor['type']]
            return np.ndarray((accessor['count'],dims), dtype, buffer,
                              view.get('byteOffset',0)+accessor.get('byteOffset',0),
                              strides=(view.get('byteStride',dtype.itemsize*dims),dtype.itemsize))

        chunks, labels, owners = [], [], []
        def visit(i, parent, owner=0):
            node = doc['nodes'][i]
            # Output detailing never becomes its own input on the next survey.
            if node.get('extras',{}).get('streetFinish'): return
            ident = node.get('extras',{}).get('atlasId')
            if ident:
                owner = self.codes.setdefault(ident,len(self.codes)+1)
            matrix = np.eye(4)
            if 'matrix' in node: matrix = np.reshape(node['matrix'],(4,4),order='F')
            else:
                matrix[:3,:3] = rotation(node.get('rotation',[0,0,0,1])) * node.get('scale',[1,1,1])
                matrix[:3,3] = node.get('translation',[0,0,0])
            matrix = parent @ matrix
            if 'mesh' in node:
                name = node.get('name','')
                for pr in doc['meshes'][node['mesh']]['primitives']:
                    if pr.get('mode',4) != 4: continue
                    pts = array(pr['attributes']['POSITION'])
                    idx = array(pr['indices']).ravel() if 'indices' in pr else np.arange(len(pts))
                    mesh = pts[idx].reshape(-1,3,3)
                    attrs = node.get('extensions',{}).get('EXT_mesh_gpu_instancing',{}).get('attributes')
                    if attrs:
                        count = len(array(next(iter(attrs.values()))))
                        scale = array(attrs['SCALE']) if 'SCALE' in attrs else np.ones((count,3))
                        move = array(attrs['TRANSLATION']) if 'TRANSLATION' in attrs else np.zeros((count,3))
                        rot = rotation(array(attrs['ROTATION'])) if 'ROTATION' in attrs else np.tile(np.eye(3),(count,1,1))
                        verts = np.einsum('nij,abj->nabi', rot*scale[:,None,:], mesh, optimize=True)
                        mesh = (verts + move[:,None,None,:]).reshape(-1,3,3)
                    mesh = np.ascontiguousarray(mesh @ matrix[:3,:3].T + matrix[:3,3], dtype='f4')
                    number = len(self.names)
                    self.names.append(name)
                    chunks.append(mesh)
                    owners.append(np.full(len(mesh),owner,np.int16))
                    labels.append(np.full(len(mesh),number,np.int32))
                    if owner: self.parts[owner].append((name,mesh))
            for child in node.get('children',[]): visit(child,matrix,owner)

        for i in doc['scenes'][0]['nodes']: visit(i,np.eye(4))
        self.faces = np.concatenate(chunks)
        self.mesh = TriangleMesh(self.tree,self.faces)
        self.owner = np.append(np.concatenate(owners),-1)
        self.part = np.append(np.concatenate(labels),-1)
        for num,parts in self.parts.items():
            mins = np.min([tri.min(axis=(0,1)) for _,tri in parts],axis=0)
            maxs = np.max([tri.max(axis=(0,1)) for _,tri in parts],axis=0)
            self.bounds[num]=[mins,maxs]

    def hit(self, origins, directions):
        result = self.tree.run(np.ascontiguousarray(origins,'f4'),np.ascontiguousarray(directions,'f4'),output=1)
        face = result['primID']
        return self.owner[face], result['tfar'], face

    def components(self, owner):
        """Choose real low-level architectural faces. Keep both sides until visibility is tested."""
        component_types = (
            (0, r'内退.*门(?:扇|$)|入口.*(?:双扇|玻璃门)|后退.*(?:门|双扇)|退入式入口玻璃门|各间独立门|门厅深处玻璃|院门双扇|南侧入口玻璃|装卸口内退卷门|内院双扇|入口木门|入口门扇|塔身下部门扇|门厅玻璃|内退双扇|^入口玻璃门$'),
            (1, r'门廊.*柱|亭柱|看台.*踏|外圈.*柱|门洞.*侧|拱廊.*侧|落地玻璃|入口.*柱|温室端面|门窗格扇|门框|门厅|门扇|廊柱|门面|底层拱|山门'),
            (2, r'首层|底层|侧窗|窗台|窗面|窗扇|分格玻璃|落地窗|窗间|竖梃|窗玻璃|门侧|横窗|栏板|砖柱|挑台'),
        )
        found = {}
        for name,mesh in self.parts[owner]:
            rank=next((p for p,pattern in component_types if re.search(pattern,name)),3)
            if rank==3 and len(found)>260:continue
            normal=np.cross(mesh[:,1]-mesh[:,0],mesh[:,2]-mesh[:,0])
            area=np.linalg.norm(normal,axis=1); mid=mesh.mean(axis=1)
            good=(area>.075)&(abs(normal[:,1])<area*.27)&(mid[:,1]>.58)&(mid[:,1]< (5.3 if rank<2 else 4.7))
            inds=np.flatnonzero(good)
            for k in inds[::max(1,len(inds)//110)]:
                n=normal[k]/area[k]
                midpt=mid[k]
                span=np.linalg.norm(np.ptp(mesh[k][:,[0,2]],axis=0))
                face_rank=rank
                if rank==0 and (span<.55 or re.search('端框|门梃|接缝|侧框|压边|刮水',name)):
                    face_rank=2
                # Adjacent triangles of a single doorway share one station candidate.
                key=(int(np.round(midpt[0]/2.7)),int(np.round(midpt[2]/2.7)),round(np.arctan2(n[2],n[0])%np.pi,1))
                item=(face_rank,abs(float(midpt[1])-1.65),-float(area[k]))
                if key not in found or item<found[key][0]:
                    found[key]=(item,midpt.astype(float),n.astype(float),name,mesh[k])
        return list(found.values())
