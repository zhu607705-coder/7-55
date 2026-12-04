extends Line2D
## Deforms a generated raster strip along the exact model polyline. The texture
## is tiled, not stretched to the path length. No curve smoothing alters contact.
static var _source_images:Dictionary={}
static var _strip_textures:Dictionary={}
var source_region:=Rect2()
var source_texture:Texture2D
func configure(source:Texture2D,region:Rect2)->void:
 # Crop original pixels once per (source, region) so Line2D repeats the texture
 # RID without repeated GPU->CPU readbacks across multiple cable instances.
 source_texture=source;source_region=region
 var source_key:String=source.resource_path if not source.resource_path.is_empty() else str(source.get_instance_id())
 var rect:=Rect2i(region)
 var strip_key:String="%s:%d,%d,%d,%d"%[source_key,rect.position.x,rect.position.y,rect.size.x,rect.size.y]
 if not _strip_textures.has(strip_key):
  if not _source_images.has(source_key):
   _source_images[source_key]=source.get_image()
  _strip_textures[strip_key]=ImageTexture.create_from_image((_source_images[source_key] as Image).get_region(rect))
 texture=_strip_textures[strip_key];width=8.0
 texture_mode=Line2D.LINE_TEXTURE_TILE;texture_repeat=CanvasItem.TEXTURE_REPEAT_ENABLED
 texture_filter=CanvasItem.TEXTURE_FILTER_NEAREST
 joint_mode=Line2D.LINE_JOINT_BEVEL;begin_cap_mode=Line2D.LINE_CAP_NONE;end_cap_mode=Line2D.LINE_CAP_NONE
 default_color=Color.WHITE
func present(path:PackedVector2Array)->void:points=path;visible=path.size()>1
