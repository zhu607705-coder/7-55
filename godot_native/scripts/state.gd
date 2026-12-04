extends Node
const Protagonist := preload("res://scripts/protagonist_profile.gd")
const PhoneBrightness = preload("res://scripts/ui/phone_brightness_policy.gd")
## Single owner of native progression, persistence, and presentation requests.
signal changed
signal feedback(message: String)
signal game_requested(config: Dictionary)
signal narrative_requested(config: Dictionary)
signal audio_requested(path: String)
signal world_teleport(position: Array)
signal media_requested(config: Dictionary)
signal world_effect_requested(config: Dictionary)
signal capture_requested(config: Dictionary)
signal story_reset
signal snapshot_saved
signal battery_reserve_used(percent: int)
signal action_completed(action: String,previous: Dictionary,next: Dictionary,result: Dictionary)
const ProfileStorage = preload("res://scripts/platform/profile_storage.gd")
const ReleaseContent = preload("res://scripts/release_content_policy.gd")
var SAVE_PATH := "user://save.json"
var BACKUP_PATH := "user://save.previous.json"
var persistence_ready := true
var save_compatibility_error := ""
var chapter_locked_save_path := ""
const SOURCE_VERSION := 36
const FLCRoomSave = preload("res://scripts/flc_room_save.gd")
const SaveDomainGuard = preload("res://scripts/save_domain_guard.gd")
const DeveloperTools = preload("res://scripts/developer_tools_policy.gd")
var _domain_guard: RefCounted = SaveDomainGuard.new()
const JOURNAL_ARCHIVE = preload("res://scripts/media/journal_archive.gd")
const MAX_PORTABLE_SAVE_BYTES := 48*1024*1024
const GameArchitecture = preload("res://scripts/architecture/game_architecture.gd")
const NavigationCommand = preload("res://scripts/architecture/commands/navigation_command.gd")
const StoryActionCommand = preload("res://scripts/architecture/commands/story_action_command.gd")
const ChapterQuery = preload("res://scripts/architecture/queries/chapter_query.gd")
const ChapterSystem = preload("res://scripts/architecture/systems/chapter_system.gd")
const ChapterMap = preload("res://scripts/chapters/chapter_map.gd")
var _architecture: GameArchitecture
# Legacy callers retain one shared dictionary; there is no parallel model/save.
var d: Dictionary:
	get: return game_architecture().get_model("Progression").snapshot
	set(value): game_architecture().get_model("Progression").snapshot = value
var modules: Array:
	get: return game_architecture().get_system("Chapters").modules
	set(value): game_architecture().get_system("Chapters").modules = value
var developer_mode := false
var formal_snapshot: Dictionary = {}
var last_result: Dictionary = {}
var _saving := false
# Only the active profile's last successful write is retained in memory.
var _save_receipt_path := ""
var _save_receipt_digest := ""
var _committed_state_digest := ""
var _journal_validator: RefCounted
var _migration: RefCounted
var _import_proof_cache: Dictionary = {}
var _replay_formal: Dictionary = {}
var _replay_save_path := ""
var _replay_base_digest := ""
var _replay_formal_objective := ""

func game_architecture() -> GameArchitecture:
	if _architecture == null:
		_architecture = GameArchitecture.new()
		_architecture.name = "GameArchitecture"
		_architecture.init()
		add_child(_architecture)
		_architecture.get_system("Chapters").navigation_changed.connect(_on_navigation_changed)
	return _architecture

func _on_navigation_changed(persist: bool) -> void:
	if persist: save_game()
	changed.emit()

func read_snapshot() -> Dictionary:
	return game_architecture().send_query(ChapterQuery.new("snapshot"))

func _ready() -> void:
	d = initial()
	if OS.has_feature("web"):
		persistence_ready=false
		return
	if not (developer_tools_available() and OS.get_cmdline_user_args().has("--fresh")):
		load_game()

func developer_tools_available() -> bool:
	return DeveloperTools.available()

func initial() -> Dictionary:
	var value = JSON.parse_string(FileAccess.get_file_as_string("res://data/initial_state.json"))
	var fresh: Dictionary = value if value is Dictionary else {}
	fresh["native"] = {"chapter": 1, "page": "alarm", "scene": "", "mode": "light", "player": {}, "settings": {"music": true, "effects": true, "volume": 0.6, "text_scale": 1.0, "reduced_motion": false}, "log": [], "completed": [], "selected_item": ""}
	return fresh

func flc_room_checkpoint(room_id:String)->Dictionary:
	return d.get("native",{}).get("flc_rooms",{}).get("rooms",{}).get(room_id,{}).duplicate(true)

func restore_flc_room(room_id:String,model:Object)->bool:
	var checkpoint:=flc_room_checkpoint(room_id)
	return not checkpoint.is_empty() and FLCRoomSave.restore(room_id,model,checkpoint)

func commit_flc_room(room_id:String,model:Object)->bool:
	var checkpoint:=FLCRoomSave.capture(room_id,model)
	if checkpoint.is_empty():return false
	var value:Dictionary=d.native.get("flc_rooms",FLCRoomSave.empty()).duplicate(true)
	value.rooms[room_id]=checkpoint
	return _commit_flc_namespace(value)

func commit_flc_snapshot(models:Dictionary,location:Dictionary)->bool:
	if not FLCRoomSave.valid_location(location):return false
	var value:Dictionary=d.native.get("flc_rooms",FLCRoomSave.empty()).duplicate(true)
	for room_id:Variant in models:
		if not room_id is String:return false
		var checkpoint:=FLCRoomSave.capture(room_id,models[room_id])
		if checkpoint.is_empty():return false
		value.rooms[room_id]=checkpoint
	value.location=location.duplicate(true)
	return _commit_flc_namespace(value)

func flc_location()->Dictionary:
	return d.get("native",{}).get("flc_rooms",{}).get("location",{}).duplicate(true)

func commit_flc_location(location:Dictionary)->bool:
	if not FLCRoomSave.valid_location(location):return false
	var value:Dictionary=d.native.get("flc_rooms",FLCRoomSave.empty()).duplicate(true)
	value.location=location.duplicate(true)
	return _commit_flc_namespace(value)

func _commit_flc_namespace(value:Dictionary)->bool:
	if developer_mode or not FLCRoomSave.valid(value):return false
	var existed:bool=d.native.has("flc_rooms")
	var before:Variant=d.native.get("flc_rooms")
	d.native.flc_rooms=value
	if save_game():return true
	if existed:d.native.flc_rooms=before
	else:d.native.erase("flc_rooms")
	return false

func asset(path: String) -> String:
	if path.begins_with("res://"): return path
	return "res://assets/" + path.trim_prefix("src/assets/").trim_prefix("assets/").trim_prefix("/")

func content(name: String) -> Variant:
	return game_architecture().get_utility("Content").read(name)

func get_pages() -> Array:
	return game_architecture().send_query(ChapterQuery.new("pages"))

func get_view(page: String) -> Dictionary:
	return game_architecture().send_query(ChapterQuery.new("view", page))

func get_actions(page: String) -> Array:
	return game_architecture().send_query(ChapterQuery.new("actions", page))

func get_c3_narrative_session(delta_ms: float = 0) -> RefCounted:
	return game_architecture().get_system("Chapters").narrative_session(delta_ms)

func get_library_story_session(delta_ms: float = 0) -> RefCounted:
	return game_architecture().get_system("Chapters").library_session(delta_ms)

func get_phone_entry_session() -> RefCounted:
	return game_architecture().get_system("Chapters").get_phone_entry_session()

func advance_phone_entry(delta_ms: float, sample_usec: int = -1) -> Array:
	var session:=get_phone_entry_session()
	if session==null: return []
	var cues: Array=[]
	for event: Dictionary in session.advance(delta_ms, sample_usec):
		if event.get("action")=="phone_refresh": changed.emit()
		elif event.has("action"): act(str(event.action),event.get("value"))
		elif event.has("feedback"): feedback.emit(str(event.feedback))
		elif event.has("cue"): cues.append(str(event.cue))
	return cues

func get_scene_session() -> RefCounted:
	for module in modules:
		var session: RefCounted=null
		if module.has_method("scene_session"): session=module.scene_session(d)
		elif module.get("library")!=null and module.library.has_method("scene_session"): session=module.library.scene_session(d)
		if session!=null: return session
	return null

func get_targets(scene: String) -> Array:
	return game_architecture().send_query(ChapterQuery.new("targets", scene))

func objective() -> String:
	return game_architecture().send_query(ChapterQuery.new("objective"))

func act(action: String, value: Variant = null) -> Dictionary:
	var outcome: Dictionary = game_architecture().send_command(StoryActionCommand.new(action, value))
	var result: Dictionary = outcome.result
	if outcome.status == "accepted": return _accept_result(action, outcome.previous, result)
	if outcome.status == "unhandled": feedback.emit(str(result.message))
	return result

func _accept_result(action: String,previous_state: Dictionary,result: Dictionary) -> Dictionary:
	var ephemeral: bool=action in ["c4_clock_begin","c4_clock_event","c4_clock_cancel","c3_rehearsal_begin","c3_rehearsal_result","c3_rehearsal_cancel","c3_chest_begin","c3_chest_clear","c3_chest_take","c3_chest_clue","c3_chest_inspect","c3_chest_place","c3_chest_turn","c3_chest_open","c3_chest_cancel"] and result.get("ephemeral",false)==true
	var previous_page: String=str(previous_state.native.page)
	# Preserve the original prank on a network action already at 1%; actual
	# battery may continue to 0 and this signal has no gameplay authority.
	if str(previous_state.networkMode)!=str(d.networkMode) and int(previous_state.phoneBattery.percent)==1:
		battery_reserve_used.emit(1)
	last_result=result
	if result.has("page"): d.native.page=str(result.page)
	if result.has("scene"):
		d.native.scene=str(result.scene); d.rpgScene=str(result.scene)
		d.runtimeMode="rpg" if not str(result.scene).is_empty() else "phone"
	if not ephemeral: get_phone_entry_session()
	if not str(result.get("message","")).is_empty():
		if not ephemeral: _record(str(result.message))
		feedback.emit(str(result.message))
	if result.has("page"): _consume_scene_open(previous_page,str(d.native.page))
	if not ephemeral:
		if not developer_mode: ChapterMap.record(d,previous_state,action,result)
		save_game(); changed.emit()
	if result.get("teleport") is Array: world_teleport.emit(result.teleport)
	if result.get("media") is Dictionary: media_requested.emit(result.media)
	if result.get("world_effect") is Dictionary: world_effect_requested.emit(result.world_effect)
	if result.get("capture") is Dictionary: capture_requested.emit(result.capture)
	if result.get("audio") is String: audio_requested.emit(result.audio)
	if result.get("game") is Dictionary: game_requested.emit(result.game)
	if result.get("narrative") is Dictionary: narrative_requested.emit(result.narrative)
	action_completed.emit(action,previous_state,d.duplicate(true),result)
	return result

func lake_module() -> RefCounted:
	return game_architecture().get_system("Chapters").lake_module()

func lake_world_stroke(world: Node,side: String,reverse: bool=false) -> Dictionary:
	var owner:=lake_module()
	if owner==null: return {}
	var previous: Dictionary=d.duplicate(true)
	var result: Dictionary=owner.world_stroke(d,world,side,reverse)
	return _accept_result("c3_world_stroke",previous,result) if not result.is_empty() else {}

func lake_world_tick(world: Node,delta: float) -> Dictionary:
	var owner:=lake_module()
	if owner==null: return {}
	# The simulation mutates only its live session on an empty tick. Keep the
	# preimage of the two ordinary event fields, not the whole story tree.
	var state := d
	var lake_before: Dictionary = state.qizhenLake.duplicate()
	var checkpoint_before: Variant = state.rpgCheckpoint
	var previous: Dictionary
	if state.qizhenLake.phase == "swan_chase":
		# complete_live_escape also replaces scalar fields in these branches.
		# Its nested values are replaced, never mutated in place.
		previous = state.duplicate()
		for key: String in ["native","ui","items","chapterThreeInterlude"]:
			previous[key] = state[key].duplicate()
	var result: Dictionary = owner.world_tick(state,world,delta)
	if result.is_empty(): return {}
	if previous.is_empty(): previous = state.duplicate()
	previous.qizhenLake = lake_before
	previous.rpgCheckpoint = checkpoint_before
	return _accept_result("c3_world_tick",previous.duplicate(true),result)

func source_app(page: String) -> String:
	return game_architecture().get_system("Chapters").source_app(page)

func _consume_scene_open(_previous: String, _next: String) -> void:
	# Opening apps never drains or restores the consumption-only battery.
	pass

func story_input_locked() -> bool:
	return get_library_story_session()!=null or get_c3_narrative_session()!=null

func _invalidate_progressive_activities() -> void:
	game_architecture().get_system("Chapters").invalidate_progressive_activities()

func cancel_progressive_activity(action: String, value: Dictionary) -> bool:
	# Retire only a matching runtime capability. Closing or replacing a view
	# must also work during a new narrative, without saving or emitting state.
	if action == "c4_puzzle_cancel":
		for module in modules:
			if module.has_method("cancel_progressive_session"):
				return module.cancel_progressive_session(value.get("session"))
	elif action == "c3_lake_logistics_cancel":
		var lake = lake_module()
		if lake != null and lake.has_method("cancel_logistics_session"):
			return lake.cancel_logistics_session(value.get("session"))
	elif action == "c3_fishing_cancel":
		var lake = lake_module()
		if lake != null:
			return lake.cancel_fishing_session(value.get("session"))
	elif action == "c3_rehearsal_cancel":
		for module in modules:
			if module.has_method("cancel_rehearsal_session"):
				return module.cancel_rehearsal_session(value.get("session"))
	elif action == "c3_chest_cancel":
		for module in modules:
			if module.has_method("cancel_chest_mechanism"):
				return module.cancel_chest_mechanism(value.get("session"))
	return false

func open_page(page: String) -> void:
	game_architecture().send_command(NavigationCommand.new("open_page", page))

func show_phone_home() -> void:
	game_architecture().send_command(NavigationCommand.new("show_phone_home"))

func resume_world_surface() -> void:
	# The shell still owns layout, focus and activity admission. Preserve the
	# existing save-before-admission order without a second refresh signal.
	if str(d.native.scene).is_empty(): return
	d.runtimeMode = "rpg"
	save_game()

func record_world_position(scene: String, key: String, anchor: Vector2, source: Vector2) -> void:
	game_architecture().get_model("Progression").record_world_position(scene, key, anchor, source)

func open_scene(scene: String) -> void:
	game_architecture().send_command(NavigationCommand.new("open_scene", scene))

func toggle_mode() -> void:
	game_architecture().send_command(NavigationCommand.new("toggle_mode", ""))

func mode_switch_unlocked() -> bool:
	return ChapterSystem.mode_switch_unlocked(d)

func mode_label() -> String:
	return "深色模式" if d.native.mode=="dark" else "浅色模式"

func _record(message: String) -> void:
	d.native.log.append({"text":message,"time":Time.get_datetime_string_from_system()})
	while d.native.log.size() > 200: d.native.log.pop_front()

func select_item(id: String) -> void:
	game_architecture().send_command(NavigationCommand.new("select_item", id))

func merge_defaults(base: Dictionary, incoming: Dictionary) -> Dictionary:
	var result := base.duplicate(true)
	for key in incoming:
		if base.has(key) and base[key] is Dictionary and incoming[key] is Dictionary:
			result[key] = merge_defaults(base[key],incoming[key])
		elif incoming[key] is Array or incoming[key] is Dictionary:
			result[key] = incoming[key].duplicate(true)
		else: result[key] = incoming[key]
	return result

func _matches_shape(template: Variant, value: Variant, depth: int = 0, location: String = "") -> bool:
	if depth > 24: return false
	if location == ".qizhenLake.journal":
		if _journal_validator == null and ResourceLoader.exists("res://scripts/chapters/c3_journal.gd"):
			_journal_validator = load("res://scripts/chapters/c3_journal.gd").new()
		return _journal_validator != null and _journal_validator.validate_journal_snapshot(value)
	if template is Dictionary:
		if not value is Dictionary: return false
		for key in template:
			if location==".ui" and key in ["brightnessRevision","brightnessUserAdjusted","brightnessLegacy100Repaired"] and not value.has(key): continue
			# Added consumption receipt; older native saves have no such field.
			# Present values still pass the ordinary boolean shape check below.
			if location==".qizhenLake" and key=="legacyNetMaterialsConsumed" and not value.has(key): continue
			# Only the versioned native import/load boundary may migrate this absence.
			if location==".actOne" and key=="tiyiUpdateStage" and not value.has(key): continue
			if not value.has(key) or not _matches_shape(template[key],value[key],depth+1,location+"."+str(key)): return false
		return true
	if template is Array:
		if not value is Array or value.size() > 10000: return false
		for entry in value:
			if location == ".native.log":
				if not entry is Dictionary or not entry.get("text") is String or not entry.get("time") is String: return false
			elif location == ".chapter4.room204Placements":
				if not entry is Dictionary or not entry.get("pieceId") is String or not entry.get("slotId") is String or not entry.get("orientation") is String: return false
			elif location in [".qizhenLake.signRotations",".ui.libraryFinalsPuzzle.optionalAc01Floors"]:
				if not entry is int and not entry is float: return false
			elif not entry is String: return false
		return _safe_json(value,depth+1)
	if template is bool: return value is bool
	if template is String: return value is String and value.length() <= 200000
	if template is int or template is float:
		return (value is int or value is float) and is_finite(float(value))
	if template == null:
		return value == null or value is String or value is bool or ((value is int or value is float) and is_finite(float(value)))
	return false

func activate_profile(key: String, read_existing: bool=true) -> Dictionary:
	if not ProfileStorage.valid_key(key) or key=="legacy": return {"ok":false,"message":"存档账号标识无效。"}
	if is_chapter_replaying(): return {"ok":false,"message":"请先返回原进度，再切换存档账号。"}
	var stores=load("res://scripts/data/cc98_store.gd")
	var legacy: Dictionary={}
	var locked_legacy := ""
	var destination: String="user://profiles/"+key+"/"
	if key=="guest" and read_existing and not FileAccess.file_exists(destination+"save.json"):
		var old: Dictionary={}
		for old_path: String in ["user://save.json", "user://save.previous.json"]:
			if _chapter_locked_file(old_path):
				locked_legacy = old_path
				break
			old = _read_native_save(old_path)
			if not old.is_empty(): break
		if not old.is_empty():
			ProfileStorage.profile="legacy";SAVE_PATH="user://save.json";BACKUP_PATH="user://save.previous.json"
			stores.posts_path="user://cc98-posts.json";stores.quest_path="user://cc98-quest-post-overrides.json"
			d=merge_defaults(initial(),old.state)
			legacy=capture_cloud_bundle()
	ProfileStorage.profile=key
	SAVE_PATH=ProfileStorage.file("save.json");BACKUP_PATH=ProfileStorage.file("save.previous.json")
	stores.posts_path=ProfileStorage.file("cc98-posts.json");stores.quest_path=ProfileStorage.file("cc98-quest-post-overrides.json")
	if DirAccess.make_dir_recursive_absolute(ProjectSettings.globalize_path(ProfileStorage.folder()))!=OK: return {"ok":false,"message":"无法准备本机存档目录。"}
	if key == "guest" and read_existing and (not locked_legacy.is_empty() or _chapter_locked_file("user://save.json") or _chapter_locked_file("user://save.previous.json")):
		var migrated_documents := _migrate_locked_guest_documents()
		if not migrated_documents.ok:
			persistence_ready = false
			return migrated_documents
	d=initial();developer_mode=false;formal_snapshot={};persistence_ready=true
	save_compatibility_error=""
	chapter_locked_save_path = ""
	_invalidate_save_receipt()
	var had_file:=FileAccess.file_exists(SAVE_PATH)
	var loaded: bool=load_game() if read_existing else false
	if not save_compatibility_error.is_empty(): return {"ok":false,"message":save_compatibility_error}
	if not loaded and chapter_locked_save_path.is_empty(): chapter_locked_save_path = locked_legacy
	if not chapter_locked_save_path.is_empty(): return {"ok":true,"hasSave":false,"chapterLocked":true}
	if not loaded and legacy.get("ok",false):
		var prepared:=prepare_cloud_bundle(legacy.bundle,legacy.images)
		if not prepared.get("ok",false): return prepared
		var installed:=install_cloud_bundle(prepared)
		if not installed.get("ok",false): return installed
		loaded=true
	return {"ok":true,"hasSave":loaded,"corrupt":read_existing and had_file and not loaded}

func _migrate_locked_guest_documents() -> Dictionary:
	# Personal documents do not depend on whether this edition can load the story.
	# Never replace edits already written in the guest profile.
	var stores = load("res://scripts/data/cc98_store.gd")
	var documents: Dictionary = {}
	for entry: Array in [["posts", "user://cc98-posts.json", stores.posts_path], ["questPostOverrides", "user://cc98-quest-post-overrides.json", stores.quest_path]]:
		if FileAccess.file_exists(entry[2]) or not FileAccess.file_exists(entry[1]): continue
		var file := FileAccess.open(entry[1], FileAccess.READ)
		if file == null: return {"ok":false,"message":"无法读取旧版个人编辑文档，原文件已保留。"}
		if file.get_length() > 8*1024*1024:
			file.close()
			return {"ok":false,"message":"旧版个人编辑文档过大，原文件已保留。"}
		var raw := file.get_as_text()
		file.close()
		var parsed := JSON.new()
		if parsed.parse(raw) != OK: return {"ok":false,"message":"旧版个人编辑文档无效，原文件已保留。"}
		documents[entry[0]] = parsed.data
	if documents.is_empty(): return {"ok":true}
	if not stores.validate_bundle(documents): return {"ok":false,"message":"旧版个人编辑文档无效，原文件已保留。"}
	if stores.import_bundle(documents) != OK: return {"ok":false,"message":"个人编辑文档迁移失败，原文件已保留，请重试。"}
	return {"ok":true}

func capture_cloud_bundle(fresh: bool=false) -> Dictionary:
	if developer_mode: return {"ok":false,"message":"开发预览不能覆盖正式存档。"}
	var formal := _replay_formal if is_chapter_replaying() else d
	if not fresh and (not chapter_locked_save_path.is_empty() or not ReleaseContent.permits_snapshot(formal)): return _chapter_lock_result()
	return _capture_portable_bundle(fresh)

func _capture_portable_bundle(fresh: bool=false, exported_snapshot: Dictionary={}) -> Dictionary:
	var source := exported_snapshot if not exported_snapshot.is_empty() else (_replay_formal if is_chapter_replaying() else d)
	var clean: Dictionary = initial() if fresh else source.duplicate(true)
	# Undo can refer to files on the previous route in this local profile.
	if clean.native.has("chapter_map"): clean.native.chapter_map.previous = ""
	if fresh and d.get("cc98") is Dictionary: clean.cc98=d.cc98.duplicate(true)
	_clear_transient_save_fields(clean)
	if not validate_snapshot(clean): return {"ok":false,"message":"当前进度尚未通过存档校验。"}
	# Validate legacy fields before retiring them from this portable copy.
	_upgrade_legacy_phone_state(clean)
	var service=load("res://scripts/data/cc98_store.gd")
	var posts: String=FileAccess.get_file_as_string(service.posts_path) if FileAccess.file_exists(service.posts_path) else "[]"
	var overrides: String=FileAccess.get_file_as_string(service.quest_path) if FileAccess.file_exists(service.quest_path) else "{}"
	if posts.to_utf8_buffer().size()>8*1024*1024 or overrides.to_utf8_buffer().size()>8*1024*1024: return {"ok":false,"message":"个人编辑文档过大。"}
	if not service.validate_bundle({"posts":JSON.parse_string(posts),"questPostOverrides":JSON.parse_string(overrides)}): return {"ok":false,"message":"个人编辑文档无效。"}
	var archive: Dictionary=JOURNAL_ARCHIVE.pack(clean)
	if not archive.ok: return {"ok":false,"message":"存档照片缺失或损坏。"}
	var assets: Array=archive.images.keys();assets.sort()
	var files: Array=[]
	if not fresh:
		for path: String in [SAVE_PATH,service.posts_path,service.quest_path]:
			if FileAccess.file_exists(path): files.append({"path":ProjectSettings.globalize_path(path),"digest":FileAccess.get_sha256(path)})
		for photo: Dictionary in JOURNAL_ARCHIVE.photos(clean):
			if photo.has("nativeImagePath"): files.append({"path":ProjectSettings.globalize_path(photo.nativeImagePath),"digest":str(photo.nativeImageSha256)})
	# Cloud paths are portable and do not identify another local account folder.
	for photo: Dictionary in JOURNAL_ARCHIVE.photos(clean):
		if photo.has("nativeImagePath"): photo.nativeImagePath="user://qizhen_journal/imported-"+str(photo.nativeImageSha256)+".png"
	var core:=JSON.stringify({"format":"7-55-godot-native","version":1,"sourceVersion":SOURCE_VERSION,"state":clean})
	if core.to_utf8_buffer().size()>8*1024*1024: return {"ok":false,"message":"核心存档过大。"}
	return {"ok":true,"bundle":{"bundleVersion":1,"stateText":core,"stores":{"posts":posts,"questPostOverrides":overrides},"assets":assets,
		"summary":{"chapter":int(clean.native.chapter),"task":("新的校园故事" if fresh else _replay_formal_objective if is_chapter_replaying() else objective()).left(200)}},"images":archive.images,"files":files}

func prepare_cloud_bundle(bundle: Variant, images: Dictionary) -> Dictionary:
	if not bundle is Dictionary or bundle.get("bundleVersion")!=1 or not bundle.get("stateText") is String or not bundle.get("stores") is Dictionary: return {"ok":false,"message":"存档封装不兼容。"}
	var raw: String=bundle.stateText
	if raw.to_utf8_buffer().size()>8*1024*1024 or not load("res://scripts/save_json_guard.gd").new().accepts(raw): return {"ok":false,"message":"核心存档格式无效。"}
	var envelope: Variant=JSON.parse_string(raw)
	if not envelope is Dictionary or envelope.get("format")!="7-55-godot-native" or envelope.get("version")!=1 or int(envelope.get("sourceVersion",0))<1 or int(envelope.sourceVersion)>SOURCE_VERSION: return {"ok":false,"message":"此存档需要兼容的游戏版本，请保留原档并更新游戏。"}
	if envelope.get("state") is Dictionary and not ReleaseContent.permits_snapshot(envelope.state): return _chapter_lock_result()
	if not validate_snapshot(envelope.get("state"),envelope.get("sourceVersion")==35) or not _valid_native_v36_fields(envelope): return {"ok":false,"message":"剧情或道具存档无效，当前进度未改变。"}
	var documents: Dictionary={}
	for key: String in ["posts","questPostOverrides"]:
		var text: Variant=bundle.stores.get(key)
		if not text is String or text.to_utf8_buffer().size()>8*1024*1024: return {"ok":false,"message":"个人编辑文档无效。"}
		documents[key]=JSON.parse_string(text)
	if not load("res://scripts/data/cc98_store.gd").validate_bundle(documents): return {"ok":false,"message":"个人编辑文档未通过校验。"}
	_upgrade_legacy_net_receipt(envelope.state);_upgrade_legacy_v36_fields(envelope.state)
	# Upgrade before defaults add brightnessRevision and conceal legacy absence.
	_upgrade_legacy_phone_state(envelope.state)
	var candidate: Dictionary=merge_defaults(initial(),envelope.state)
	_sanitize_runtime_resume(candidate)
	var archive: Dictionary=JOURNAL_ARCHIVE.prepare(candidate,images)
	if not archive.ok: return {"ok":false,"message":"照片未下载完整或校验失败，当前进度未改变。"}
	return {"ok":true,"state":candidate,"images":archive.images,"stores":documents}

func install_cloud_bundle(prepared: Dictionary, explicit_restart: bool=false) -> Dictionary:
	if is_chapter_replaying(): return {"ok":false,"message":"请先返回原进度，再切换云存档。"}
	if not prepared.get("ok",false) or not prepared.get("state") is Dictionary: return {"ok":false,"message":"不能载入未经校验的存档。"}
	if not ReleaseContent.permits_snapshot(prepared.state) or (not chapter_locked_save_path.is_empty() and not explicit_restart): return _chapter_lock_result()
	if not validate_snapshot(prepared.state): return {"ok":false,"message":"不能载入未经校验的存档。"}
	if explicit_restart and not preserve_chapter_locked_save(): return {"ok":false,"message":"未能保留旧存档，请先导出备份。"}
	var candidate: Dictionary=prepared.state.duplicate(true)
	var installed: Dictionary=JOURNAL_ARCHIVE.install(candidate,prepared.images)
	if not installed.ok: return {"ok":false,"message":"照片写入失败，当前进度未改变。"}
	var service=load("res://scripts/data/cc98_store.gd")
	var paths: Array[String]=[SAVE_PATH,BACKUP_PATH,service.posts_path,service.quest_path]
	var prior: Dictionary={}
	for path in paths: prior[path]=FileAccess.get_file_as_bytes(path) if FileAccess.file_exists(path) else null
	# Keep the original owner so a failed install cannot invalidate its sessions.
	var previous: Dictionary=d
	var document_error: Error=service.import_bundle(prepared.stores)
	if document_error==OK:
		d=candidate
		if save_game(explicit_restart):
			chapter_locked_save_path = ""
			story_reset.emit();changed.emit()
			return {"ok":true}
	d=previous
	_invalidate_save_receipt()
	for path in prior:
		if prior[path]==null:
			if FileAccess.file_exists(path): DirAccess.remove_absolute(ProjectSettings.globalize_path(path))
		else:
			var file:=FileAccess.open(path,FileAccess.WRITE)
			if file: file.store_buffer(prior[path]);file.close()
	JOURNAL_ARCHIVE.rollback(installed.created)
	return {"ok":false,"message":"本机写入失败，原进度已保留，请重试或导出备份。"}

func _safe_json(value: Variant, depth: int = 0) -> bool:
	if depth > 24: return false
	if value is Dictionary:
		if value.size() > 10000: return false
		for key in value:
			if (not key is String and not key is StringName) or not _safe_json(value[key],depth+1): return false
	elif value is Array:
		if value.size() > 10000: return false
		for entry in value:
			if not _safe_json(entry,depth+1): return false
	elif value is String:
		if value.length() > 200000: return false
	elif value is int or value is float:
		if not is_finite(float(value)): return false
	elif value != null and not value is bool: return false
	return true

func validate_snapshot(value: Variant, allow_legacy_v35_fields: bool=false) -> bool:
	if not value is Dictionary or not _safe_json(value): return false
	if not _matches_shape(initial(),value): return false
	if not PhoneBrightness.valid_preference(value.ui): return false
	if not _domain_guard.validate(value): return false
	if value.native.has("chapter_map") and not ChapterMap.valid(value.native.chapter_map): return false
	if value.native.has(Protagonist.SAVE_KEY) and value.native[Protagonist.SAVE_KEY] not in Protagonist.VARIANTS: return false
	if not allow_legacy_v35_fields and not value.actOne.has("tiyiUpdateStage"): return false
	if value.actOne.has("tiyiUpdateStage") and value.actOne.tiyiUpdateStage not in preload("res://scripts/chapters/tiyi_access.gd").STAGES: return false
	if value.ui.has("homeDeskReturnScene") and value.ui.homeDeskReturnScene not in [null,"phone_home","bonsai"]: return false
	if value.native.has("campus_network_account") and not preload("res://scripts/chapters/campus_network_account.gd").valid(value.native.campus_network_account):return false
	if value.native.has("flc_rooms") and not FLCRoomSave.valid(value.native.flc_rooms):return false
	# The studio checkpoint is optional for old saves; present checkpoints stay bounded.
	if value.native.has("theater_chest") and not preload("res://scripts/games/theater_chest_mechanism.gd").valid(value): return false
	if not preload("res://scripts/chapters/c35_investigation.gd").valid(value): return false
	if value.native.has("c4_clock_chain") and not preload("res://scripts/games/chapter4_clock_chain.gd").valid_state(value): return false
	if value.native.has("c4_duty_board") and not preload("res://scripts/games/chapter4_duty_board.gd").valid(value.native.c4_duty_board): return false
	if value.native.has("c4_plate_press") and not load("res://scripts/objects/room201_press_model.gd").valid(value.native.c4_plate_press): return false
	if value.native.has("c4_media_studio") and not load("res://scripts/objects/room302_studio_model.gd").valid(value.native.c4_media_studio): return false
	if int(value.native.chapter) != float(value.native.chapter) or int(value.native.chapter) < 1 or int(value.native.chapter) > 4: return false
	if value.native.mode not in ["light","dark"]: return false
	var scenes := ["", "campus_bootstrap", "campus_qizhen_loop", "dorm_hub", "library_interior", "canteen_interior", "theater_interior", "qizhen_lake", "duan_yongping_temporal_maze"]
	if value.native.scene not in scenes or value.rpgScene not in scenes: return false
	if value.networkMode not in ["campus_wifi","cellular","offline"]: return false
	if value.runtimeMode not in ["phone","rpg"]: return false
	if value.chapter4.floor not in ["A1","A2","A3"] or value.chapter4.mode not in ["light","dark"]: return false
	if value.chapter4.timeState not in ["2245_opening","1225_bakery","1850_evening","2245_maintenance","0754_blackout","0755_morning"]: return false
	if float(value.phoneBattery.percent) < 0 or float(value.phoneBattery.percent) > 100: return false
	if float(value.native.settings.volume) < 0 or float(value.native.settings.volume) > 1: return false
	if float(value.native.settings.text_scale) < .5 or float(value.native.settings.text_scale) > 3: return false
	var optional_templates := {
		"dorm_props":{"cabinet_open":false,"lamp_01_on":false,"lamp_03_on":false},
		"c3_reversal_pending":false,"c3_theater_entry_seen":false,
		"c3_pending_handoff":{"id":"","scene":"","paperX":0.0,"paperY":0.0,"playerX":0.0,"playerY":0.0,"paperFrame":0,"paperFlip":false,"paperAngle":0.0},
		"alarm_ringing":false,"wake_warned":false,"flower_eight_visible":false,"friend_scatter_pending":false,"tower_key_pending":false,
		"c35_frame":"","c35_voice_stage":"","c35_summary_choice":"","c4_bio":"","c4_context":"","c4_last_dialogue":"","checkpoint_id":"",
		"lib_catalog_results":false,"lib_dialogue_index":0,"lib_selected_photo":"","lib_photo_filter":"","lib_admission_recorded":false,
		"c4_elevator_transport":false,"c4_native_elevator_completed":false,
		"c35_listened":[],"c35_reviewed":[],"c35_voice_selection":[],"c35_photo_selection":[],"c35_route_selection":[],"lib_catalog_result_ids":[],
		"c35_network_filters":{"time":"all","session":"all","area":"all"},"c3_tray_slots":[],"positions":{},"c4_stair_proof":{},"c4_closure_proof":{},
		"save_import":{"kind":"","source_version":0,"normalizer_sha256":"","legacy_completed":false,"proof_facts":[],"source_chapter4":{}}
	}
	for key in optional_templates:
		if not value.native.has(key): continue
		if key == "c3_tray_slots":
			if not value.native[key] is Array: return false
			for slot in value.native[key]:
				if not slot is Dictionary or not (slot.get("x") is int or slot.get("x") is float) or not (slot.get("y") is int or slot.get("y") is float): return false
		elif not _matches_shape(optional_templates[key],value.native[key],0,".native."+key): return false
	if value.native.has("c3_pending_handoff"):
		var handoff: Dictionary=value.native.c3_pending_handoff
		if handoff.id not in ["canteen_escape","theater_admission"]: return false
		if handoff.scene!=("canteen_interior" if handoff.id=="canteen_escape" else "theater_interior"): return false
		if handoff.paperFrame<0 or handoff.paperFrame>100 or absf(handoff.paperAngle)>36000: return false
		for key in ["paperX","paperY","playerX","playerY"]:
			if absf(handoff[key])>10000: return false
	for point in value.native.get("positions",{}).values():
		if not point is Dictionary or not (point.get("x") is int or point.get("x") is float) or not (point.get("y") is int or point.get("y") is float): return false

	if int(value.native.chapter) == 4 or value.chapter4.floor in ["A2","A3"] or value.chapter4.completed:
		var facts: Array = value.chapter4.factIds
		if value.chapter4.floor == "A3":
			if not value.native.get("c4_elevator_transport",false): return false
			for fact in ["classroom_104_chalk_residual_observed","classroom_105_terminal_replay_checked","elevator_history_calibrated"]:
				if fact not in facts: return false
			# Active native transport may precede dark history observation. Browser
			# migration still requires the complete source-normalized origin proof.
			if not value.native.get("c4_native_elevator_completed",false) and "elevator_history_observed" not in facts: return false
			if value.native.has("save_import") and not value.native.get("c4_native_elevator_completed",false) and not _valid_import_proof(value,"elevator"): return false
		if value.chapter4.floor == "A2" and ("misaligned_stair_solved" not in facts or not _valid_stair_proof(value)): return false
		if value.chapter4.completed:
			if not value.chapter4.exteriorClosureAcknowledged or "exterior_closure_acknowledged" not in facts: return false
			var closure: Variant = value.native.get("c4_closure_proof",{})
			if not closure is Dictionary: return false
			if closure.get("source") == "browser_save":
				if not _valid_import_proof(value,"closure"): return false
			else:
				if closure.get("consumer") != "ChapterFourStarLampClosure" or not closure.get("acknowledged") is bool or not closure.acknowledged or not (closure.get("playbackMs") is int or closure.get("playbackMs") is float):return false
				# Only the validated controller session writes this mode. Old native
				# proofs without it retain their original5800ms requirement.
				var mode:Variant=closure.get("playbackMode","normal")
				if not mode is String or mode not in ["normal","reduced_motion"]:return false
				if float(closure.playbackMs)<(3600.0 if mode=="reduced_motion" else 5800.0):return false

	for key in value.items:
		if not value.items[key] is bool: return false
	for entry in value.native.log:
		if not entry is Dictionary or not entry.get("text") is String or not entry.get("time") is String: return false
	for fact in value.chapter4.factIds:
		if not fact is String: return false
	if not value.native.player.is_empty():
		if not value.native.player.get("x") is float and not value.native.player.get("x") is int: return false
		if not value.native.player.get("y") is float and not value.native.player.get("y") is int: return false
	return true

func _migration_instance() -> RefCounted:
	if _migration == null and ResourceLoader.exists("res://scripts/save_migration.gd"): _migration = load("res://scripts/save_migration.gd").new()
	return _migration

func _valid_import_proof(value: Dictionary,kind: String) -> bool:
	var service := _migration_instance()
	if service == null: return false
	var key := JSON.stringify([kind,value.native.get("save_import"),value.native.get("c4_stair_proof"),value.native.get("c4_closure_proof"),value.native.get("c4_elevator_transport"),value.chapter4.factIds,value.chapter4.completed]).sha256_text()
	if not _import_proof_cache.has(key):
		if _import_proof_cache.size() > 32: _import_proof_cache.clear()
		_import_proof_cache[key] = service.validate_import_proof(value,kind)
	return bool(_import_proof_cache[key])

func _valid_stair_proof(value: Dictionary) -> bool:
	var proof: Variant = value.native.get("c4_stair_proof",{})
	if not proof is Dictionary: return false
	if proof.get("source") == "browser_save": return _valid_import_proof(value,"stair")
	if proof.get("kind") != "chapter4_stair_campaign" or not proof.get("doorTraversed") is bool or not proof.doorTraversed or not proof.get("levels") is Array or proof.levels.size() != 4: return false
	for record in proof.levels:
		if not record is Dictionary or not record.get("id") is String or not record.get("actions") is Array: return false
		for action in record.actions:
			if not action is Dictionary or not action.get("type") is String: return false
			match action.type:
				"view":
					if not action.get("value") is String: return false
				"walk":
					if not action.get("node") is String: return false
				"step":
					if not action.get("id") is String or not (action.get("delta") is int or action.get("delta") is float) or float(action.delta) not in [-1.0,1.0]: return false
				_: return false
	return load("res://scripts/games/chapter4_stair_model.gd").validate_result(proof)

func _clear_transient_save_fields(snapshot: Dictionary) -> void:
	snapshot.ui.controlCenterOpen = false
	snapshot.ui.inventoryOpen = false
	snapshot.ui.selectedItem = null
	snapshot.native.selected_item = ""

func _invalidate_save_receipt() -> void:
	_save_receipt_path = ""
	_save_receipt_digest = ""
	_committed_state_digest = ""

func current_save_digest() -> String:
	if _save_receipt_path != SAVE_PATH:
		_invalidate_save_receipt()
		_save_receipt_path = SAVE_PATH
		_save_receipt_digest = FileAccess.get_sha256(SAVE_PATH) if FileAccess.file_exists(SAVE_PATH) else ""
	return _save_receipt_digest

func save_game(explicit_restart: bool=false) -> bool:
	if not persistence_ready or developer_mode or _saving or not ReleaseContent.permits_snapshot(d) or not validate_snapshot(d): return false
	if not chapter_locked_save_path.is_empty() and not explicit_restart: return false
	if is_chapter_replaying(): return true # Replays never write the formal slot.
	var clean := d.duplicate(true)
	_upgrade_legacy_phone_state(clean)
	_clear_transient_save_fields(clean)
	var state_digest := JSON.stringify(clean).sha256_text()
	# Verify the file still exists and matches our receipt before reusing a
	# write. A missing, damaged or externally replaced primary needs repair.
	var prior_bytes := _read_save_bytes(SAVE_PATH)
	var prior_digest := _digest_save_bytes(prior_bytes)
	if _save_receipt_path == SAVE_PATH and not prior_digest.is_empty() and prior_digest == _save_receipt_digest and state_digest == _committed_state_digest:
		return true
	var envelope := {"format": "7-55-godot-native", "version": 1, "sourceVersion": SOURCE_VERSION,
		"savedAt": Time.get_datetime_string_from_system(true), "state": clean}
	var payload := JSON.stringify(envelope, "\t")
	var bytes := payload.to_utf8_buffer()
	if bytes.size() > 8*1024*1024 or not load("res://scripts/save_json_guard.gd").new().accepts(payload): return false
	_saving = true
	var error := _write_save_file(SAVE_PATH + ".tmp", bytes)
	var protected_backup := _chapter_locked_file(BACKUP_PATH) and not _chapter_locked_save_archived(BACKUP_PATH)
	if error == OK and not prior_bytes.is_empty() and not protected_backup and not (explicit_restart and _chapter_locked_file(SAVE_PATH)):
		var known_primary := _save_receipt_path == SAVE_PATH and not _committed_state_digest.is_empty() and prior_digest == _save_receipt_digest
		if known_primary or not _decode_native_save(prior_bytes.get_string_from_utf8()).is_empty():
			error = _write_save_file(BACKUP_PATH + ".tmp", prior_bytes)
			if error == OK: error = _replace_save_file(BACKUP_PATH)
			if error != OK: _remove_save_temp(BACKUP_PATH)
	if error == OK: error = _replace_save_file(SAVE_PATH)
	_saving = false
	if error != OK:
		_remove_save_temp(SAVE_PATH)
		_invalidate_save_receipt()
		return false
	_save_receipt_path = SAVE_PATH
	_save_receipt_digest = _digest_save_bytes(bytes)
	_committed_state_digest = state_digest
	snapshot_saved.emit()
	return true

func _digest_save_bytes(bytes: PackedByteArray) -> String:
	if bytes.is_empty(): return ""
	var hash := HashingContext.new()
	hash.start(HashingContext.HASH_SHA256)
	hash.update(bytes)
	return hash.finish().hex_encode()

func _write_save_file(path: String, bytes: PackedByteArray) -> Error:
	var file := FileAccess.open(path, FileAccess.WRITE)
	if file == null: return FileAccess.get_open_error()
	file.store_buffer(bytes)
	file.flush()
	var error := file.get_error()
	file.close()
	return error

func _replace_save_file(path: String) -> Error:
	return DirAccess.rename_absolute(ProjectSettings.globalize_path(path + ".tmp"), ProjectSettings.globalize_path(path))

func _remove_save_temp(path: String) -> void:
	var temporary := path + ".tmp"
	if FileAccess.file_exists(temporary):
		DirAccess.remove_absolute(ProjectSettings.globalize_path(temporary))

func _future_native_save(envelope: Variant) -> bool:
	if not envelope is Dictionary: return false
	var version: Variant=envelope.get("sourceVersion")
	return (version is int or version is float or (version is String and version.is_valid_float())) and float(version) > SOURCE_VERSION

func _protect_future_saves() -> bool:
	# Inspect both files before selecting either: a valid primary must not rotate
	# over a newer backup. Keep writes disabled until a compatible profile opens.
	for path: String in [SAVE_PATH,BACKUP_PATH]:
		var raw := _read_save_bytes(path).get_string_from_utf8()
		if raw.is_empty() or not load("res://scripts/save_json_guard.gd").new().accepts(raw): continue
		var envelope: Variant=JSON.parse_string(raw)
		if _future_native_save(envelope):
			persistence_ready=false
			save_compatibility_error="本机存档或备份来自较新游戏版本，请更新游戏；原文件未改动。"
			return false
	return true

func _read_save_bytes(path: String) -> PackedByteArray:
	var file := FileAccess.open(path, FileAccess.READ)
	if file == null: return PackedByteArray()
	var length := file.get_length()
	var bytes := file.get_buffer(length) if length <= 8*1024*1024 else PackedByteArray()
	file.close()
	return bytes

func _read_native_save(path: String) -> Dictionary:
	return _decode_native_save(_read_save_bytes(path).get_string_from_utf8())

func _chapter_locked_file(path: String) -> bool:
	if ReleaseContent.chapter_available(3) or not FileAccess.file_exists(path): return false
	var raw := _read_save_bytes(path).get_string_from_utf8()
	if raw.is_empty() or not load("res://scripts/save_json_guard.gd").new().accepts(raw): return false
	var envelope: Variant = JSON.parse_string(raw)
	return envelope is Dictionary and envelope.get("format") == "7-55-godot-native" and envelope.get("state") is Dictionary and not ReleaseContent.permits_snapshot(envelope.state)

func _chapter_lock_result() -> Dictionary:
	return {"ok":false,"message":ReleaseContent.CHAPTER_LIMIT_NOTICE,"chapterLocked":true}

func preserve_chapter_locked_save() -> bool:
	# An explicit restart can resume the available chapters without rotating
	# either old checkpoint out before its exact bytes have been archived.
	for path: String in [SAVE_PATH, BACKUP_PATH, chapter_locked_save_path]:
		if not _chapter_locked_file(path): continue
		var bytes := _read_save_bytes(path)
		var archive := _chapter_locked_archive_path(path, bytes)
		if FileAccess.file_exists(archive):
			if _read_save_bytes(archive) != bytes: return false
		else:
			var error := _write_save_file(archive + ".tmp", bytes)
			if error == OK: error = _replace_save_file(archive)
			if error != OK:
				_remove_save_temp(archive)
				return false
	return true

func _chapter_locked_archive_path(path: String, bytes: PackedByteArray) -> String:
	var name := path.get_file().get_basename() + ".before-online-chapter-limit-" + _digest_save_bytes(bytes).left(16) + ".json"
	return SAVE_PATH.get_base_dir().path_join(name)

func _chapter_locked_save_archived(path: String) -> bool:
	var bytes := _read_save_bytes(path)
	return not bytes.is_empty() and _read_save_bytes(_chapter_locked_archive_path(path, bytes)) == bytes

func chapter_backup_files() -> PackedStringArray:
	var paths := PackedStringArray()
	if not chapter_locked_save_path.is_empty(): paths.append(chapter_locked_save_path)
	if BACKUP_PATH not in paths and _chapter_locked_file(BACKUP_PATH): paths.append(BACKUP_PATH)
	var folder := SAVE_PATH.get_base_dir()
	for name: String in DirAccess.get_files_at(folder):
		if name.begins_with("save.") and name.contains(".before-online-chapter-limit-") and name.ends_with(".json"):
			paths.append(folder.path_join(name))
	return paths

func _decode_native_save(raw: String) -> Dictionary:
	var envelope := _parse_native_save(raw)
	if not envelope.is_empty(): _upgrade_native_save(envelope.state)
	return envelope

func _parse_native_save(raw: String) -> Dictionary:
	if raw.is_empty(): return {}
	if not load("res://scripts/save_json_guard.gd").new().accepts(raw): return {}
	var envelope = JSON.parse_string(raw)
	if not envelope is Dictionary or envelope.get("format") != "7-55-godot-native": return {}
	if _future_native_save(envelope): return {}
	if not (envelope.get("version") is int or envelope.get("version") is float) or envelope.version != 1: return {}
	if not validate_snapshot(envelope.get("state"),envelope.get("sourceVersion")==35): return {}
	if not _valid_native_v36_fields(envelope): return {}
	return envelope

func _upgrade_native_save(snapshot: Dictionary) -> void:
	_upgrade_legacy_net_receipt(snapshot)
	_upgrade_legacy_v36_fields(snapshot)
	_upgrade_legacy_phone_state(snapshot)

func _valid_native_v36_fields(envelope: Dictionary) -> bool:
	# A missing field is an exact v35 migration, never an unbounded old-schema pass.
	if envelope.state.actOne.has("tiyiUpdateStage"): return true
	var version: Variant=envelope.get("sourceVersion")
	return (version is int or version is float) and version==35

func _upgrade_legacy_v36_fields(snapshot: Dictionary) -> void:
	var a: Dictionary=snapshot.actOne
	if not a.has("tiyiUpdateStage"):
		# Preserve earned exercise/water, never infer installation from C1's 7,
		# network mode, chapter number or an advanced phase alone.
		a.tiyiUpdateStage="legacy_ready" if a.exerciseStarted or a.weatherWaterTaken else "not_started"

func _upgrade_legacy_phone_state(snapshot: Dictionary) -> void:
	PhoneBrightness.upgrade_legacy(snapshot)
	# Old charging sessions were never durable. Retire their scalar metadata
	# without inventing energy; brightness repair above is separately bounded.
	snapshot.phoneBattery.erase("lowPowerMode")
	snapshot.phoneBattery.erase("rechargeCount")
	var previous_page: Variant=snapshot.ui.get("homeDeskReturnScene")
	if previous_page in ["phone_home","bonsai"] and snapshot.actOne.phase=="prologue" and not snapshot.flags.checkinDone and snapshot.runtimeMode=="phone" and snapshot.currentScene=="desktop":
		snapshot.currentScene=previous_page
		if snapshot.native.page=="desktop": snapshot.native.page=previous_page
	snapshot.ui.erase("homeDeskReturnScene")
	if snapshot.native.get("save_import") is Dictionary:
		var migration:=_migration_instance()
		if migration!=null: migration.upgrade_phone_predecessor_provenance(snapshot)

func _upgrade_legacy_net_receipt(snapshot: Dictionary) -> void:
	# Raw native save has already passed structural/domain validation. Preserve
	# explicit false, and never derive previously spent materials from phase.
	var q: Dictionary=snapshot.qizhenLake
	if not q.has("legacyNetMaterialsConsumed"):
		q.legacyNetMaterialsConsumed=q.netCombined and q.lockerOpened and not q.magneticRodCombined

func _sanitize_runtime_resume(snapshot: Dictionary) -> void:
	if snapshot.theaterHunt.propBoxOpened: preload("res://scripts/games/theater_chest_mechanism.gd").ensure(snapshot)
	_upgrade_legacy_phone_state(snapshot)
	if snapshot.actOne.phase == "prologue" and snapshot.flags.checkinDone:
		snapshot.currentScene = "ending"
		snapshot.native.page = "ending"
	# An early save from before the gate may already be dark. Restore the
	# accessible mode before presenting a world that has no switch yet.
	if not ChapterSystem.mode_switch_unlocked(snapshot):
		snapshot.native.mode="light"
		snapshot.themeMode="normal"
		for domain: String in ["chapter4","canteenHunt","theaterHunt","qizhenLake"]:
			snapshot[domain].mode="light"
	# The source lake rehydrates at its checkpoint, not a stale moving/chasing
	# framebuffer position. This never alters a saved photo recipe or story fact.
	var positions: Dictionary=snapshot.native.get("positions",{})
	for key in positions.keys():
		if str(key).begins_with("qizhen_lake:"): positions.erase(key)
	if snapshot.native.scene=="qizhen_lake": snapshot.native.player={}

func at_unstarted_opening() -> bool:
	return int(d.native.chapter) == 1 and d.native.page == "alarm" and d.native.scene == "" and not d.native.get("alarm_ringing", false)

func choose_opening_protagonist(variant: String) -> bool:
	if variant not in Protagonist.VARIANTS or not at_unstarted_opening(): return false
	var old: Variant = d.native.get(Protagonist.SAVE_KEY)
	if variant == Protagonist.variant(d): return true
	d.native[Protagonist.SAVE_KEY] = variant
	if not save_game():
		if old == null: d.native.erase(Protagonist.SAVE_KEY)
		else: d.native[Protagonist.SAVE_KEY] = old
		return false
	changed.emit()
	return true

func load_game() -> bool:
	_clear_chapter_replay()
	_invalidate_save_receipt()
	chapter_locked_save_path = ""
	if not _protect_future_saves(): return false
	for path: String in [SAVE_PATH, BACKUP_PATH]:
		if _chapter_locked_file(path):
			chapter_locked_save_path = path
			return false
		var bytes := _read_save_bytes(path)
		var envelope := _parse_native_save(bytes.get_string_from_utf8())
		if envelope.is_empty(): continue
		if path == SAVE_PATH and envelope.get("sourceVersion") == SOURCE_VERSION:
			# Compare future saves to the state exactly as it was stored.
			# Resume repairs and schema upgrades will therefore still write.
			_save_receipt_path = SAVE_PATH
			_save_receipt_digest = _digest_save_bytes(bytes)
			_committed_state_digest = JSON.stringify(envelope.state).sha256_text()
		_upgrade_native_save(envelope.state)
		d = merge_defaults(initial(), envelope.state)
		_sanitize_runtime_resume(d)
		if path == BACKUP_PATH: _record("主存档损坏，已恢复上一份有效存档。")
		return true
	return false

func export_save(path: String, chapter_backup: String="") -> Error:
	# Portable exports must never bypass the ordinary save/backup writer.
	var destination:=ProjectSettings.globalize_path(path).simplify_path()
	for reserved: String in [SAVE_PATH,BACKUP_PATH]:
		if destination==ProjectSettings.globalize_path(reserved).simplify_path(): return ERR_UNAUTHORIZED
	var backup := chapter_backup if not chapter_backup.is_empty() else chapter_locked_save_path
	if not backup.is_empty() and backup not in chapter_backup_files(): return ERR_UNAUTHORIZED
	var snapshot: Dictionary = (_replay_formal if is_chapter_replaying() else d) if backup.is_empty() else _read_native_save(backup).get("state", {})
	var captured := _capture_portable_bundle(false, snapshot) if not snapshot.is_empty() else {}
	if not captured.get("ok",false):
		if backup.is_empty(): return ERR_INVALID_DATA
		var original := _read_save_bytes(backup)
		return ERR_INVALID_DATA if original.is_empty() else _write_save_file(path, original)
	var envelope: Dictionary=JSON.parse_string(captured.bundle.stateText)
	envelope.journalImages=captured.images
	envelope.cc98Stores={"posts":JSON.parse_string(captured.bundle.stores.posts),"questPostOverrides":JSON.parse_string(captured.bundle.stores.questPostOverrides)}
	var payload := JSON.stringify(envelope,"\t")
	if payload.to_utf8_buffer().size() > MAX_PORTABLE_SAVE_BYTES or not load("res://scripts/save_json_guard.gd").new().accepts(payload): return ERR_INVALID_DATA
	var file := FileAccess.open(path,FileAccess.WRITE)
	if not file: return FileAccess.get_open_error()
	file.store_string(payload)
	file.flush()
	var error := file.get_error()
	file.close()
	return error

func import_save(path: String) -> Dictionary:
	if is_chapter_replaying(): return {"ok":false,"message":"请先返回原进度，再导入存档。"}
	if not FileAccess.file_exists(path): return {"ok":false,"message":"找不到存档文件。"}
	var file := FileAccess.open(path,FileAccess.READ)
	if not file: return {"ok":false,"message":"无法读取存档文件，当前进度未改变。"}
	if file.get_length() > MAX_PORTABLE_SAVE_BYTES:
		file.close()
		return {"ok":false,"message":"文件过大，不是有效存档。"}
	var raw := file.get_as_text()
	file.close()
	var guard = load("res://scripts/save_json_guard.gd").new()
	if not guard.accepts(raw): return {"ok":false,"message":"JSON 格式无效，当前进度未改变。"}
	var envelope = JSON.parse_string(raw)
	if not envelope is Dictionary: return {"ok":false,"message":"存档必须是完整的 JSON 对象。"}
	var candidate: Dictionary = {}
	var message := "存档已导入。"
	var warnings: Array = []
	var pending_stores: Dictionary = {}
	var pending_images: Dictionary = {}
	var portable_media := false
	var store_service: Script
	if envelope.get("format") == "7-55-godot-native":
		if _future_native_save(envelope): return {"ok":false,"message":"存档来自较新游戏版本，请更新游戏；当前进度未改变。"}
		if envelope.get("state") is Dictionary and not ReleaseContent.permits_snapshot(envelope.state): return _chapter_lock_result()
		if not (envelope.get("version") is int or envelope.get("version") is float) or envelope.version != 1 or not validate_snapshot(envelope.get("state"),envelope.get("sourceVersion")==35): return {"ok":false,"message":"原生存档结构或剧情凭据无效，当前进度未改变。"}
		if not _valid_native_v36_fields(envelope): return {"ok":false,"message":"新增存档字段无效，当前进度未改变。"}
		_upgrade_legacy_net_receipt(envelope.state)
		_upgrade_legacy_v36_fields(envelope.state)
		_upgrade_legacy_phone_state(envelope.state)
		candidate = merge_defaults(initial(),envelope.state)
		if envelope.has("cc98Stores"):
			store_service=load("res://scripts/data/cc98_store.gd")
			if not store_service.validate_bundle(envelope.cc98Stores): return {"ok":false,"message":"个人编辑内容无效，当前进度未改变。"}
			pending_stores=envelope.cc98Stores
		if envelope.has("journalImages"):
			var prepared: Dictionary=JOURNAL_ARCHIVE.prepare(candidate,envelope.journalImages)
			if not prepared.ok: return {"ok":false,"message":"存档照片损坏或不完整，当前进度未改变。"}
			pending_images=prepared.images; portable_media=true
	else:
		var migration := _migration_instance()
		if migration == null: return {"ok":false,"message":"浏览器存档迁移组件不可用。"}
		var decoded: Dictionary = migration.decode(raw,initial())
		if not decoded.get("ok",false): return decoded
		candidate = decoded.state
		if not ReleaseContent.permits_snapshot(candidate): return _chapter_lock_result()
		if not validate_snapshot(candidate): return {"ok":false,"message":"迁移后的存档未通过原生完整性校验，当前进度未改变。"}
		message = str(decoded.get("message","浏览器存档已迁移。"))
		warnings = decoded.get("warnings",[])
		if decoded.get("stores") is Dictionary:
			store_service = load("res://scripts/data/cc98_store.gd")
			pending_stores = {"posts":store_service.load_posts(),"questPostOverrides":store_service.load_quest_overrides()}
			pending_stores.merge(decoded.stores,true)
			if not store_service.validate_bundle(pending_stores):
				warnings.append("CC98 编辑内容未通过校验，已保留本机内容。")
				pending_stores = {}
	if not chapter_locked_save_path.is_empty(): return _chapter_lock_result()
	_sanitize_runtime_resume(candidate)
	var installed_images: Dictionary={"ok":true,"created":[]}
	if portable_media:
		installed_images=JOURNAL_ARCHIVE.install(candidate,pending_images)
		if not installed_images.ok: return {"ok":false,"message":"存档照片写入失败，当前进度未改变。"}
	# Candidate writes never touch the prior dictionary. Restore its identity
	# as well as its values if the disk write fails.
	var previous := d
	var was_developer := developer_mode
	var previous_backup := formal_snapshot.duplicate(true)
	d = candidate
	developer_mode = false
	formal_snapshot = {}
	if not save_game():
		JOURNAL_ARCHIVE.rollback(installed_images.created)
		d = previous
		developer_mode = was_developer
		formal_snapshot = previous_backup
		return {"ok":false,"message":"写入存档失败，当前进度未改变。"}
	if not pending_stores.is_empty() and store_service.import_bundle(pending_stores) != OK: warnings.append("剧情进度已导入，但 CC98 编辑文件写入失败。")
	story_reset.emit()
	changed.emit()
	return {"ok":true,"message":message+("\n"+"\n".join(warnings) if not warnings.is_empty() else ""),"warnings":warnings}

func new_game() -> void:
	_clear_chapter_replay()
	var posts = d.get("cc98",{}).duplicate(true)
	var variant := Protagonist.variant(d)
	d = initial()
	if variant == Protagonist.FEMALE: d.native[Protagonist.SAVE_KEY] = variant
	if not posts.is_empty(): d["cc98"] = posts
	developer_mode = false
	story_reset.emit()
	save_game()
	changed.emit()

func restart_chapter_limited_save() -> bool:
	if chapter_locked_save_path.is_empty() or not preserve_chapter_locked_save(): return false
	var previous := d
	d = initial()
	if not save_game(true):
		d = previous
		return false
	chapter_locked_save_path = ""
	story_reset.emit()
	changed.emit()
	return true

func is_chapter_replaying() -> bool:
	return not _replay_formal.is_empty()

func _clear_chapter_replay() -> void:
	_replay_formal = {}
	_replay_save_path = ""
	_replay_base_digest = ""
	_replay_formal_objective = ""

func chapter_map_view() -> Dictionary:
	return {
		"nodes": ChapterMap.statuses(d),
		"current": ChapterMap.current_stop(_replay_formal if is_chapter_replaying() else d),
		"replay": ChapterMap.current_stop(d) if is_chapter_replaying() else "",
		"replaying": is_chapter_replaying(),
		"restore": not ChapterMap.data(d).previous.is_empty(),
		"can_apply": _chapter_replay_can_apply(),
		"reduced_motion": d.native.settings.get("reduced_motion",false),
	}

func chapter_map_destination(id: String) -> Dictionary:
	if developer_mode or not persistence_ready: return {}
	var map := ChapterMap.data(d)
	if id != "prior" and ChapterMap.statuses(d).get(id) != "ready": return {}
	var snapshot := ChapterMap.decode(str(map.previous if id == "prior" else map.records.get(id,"")))
	if snapshot.is_empty() or not ReleaseContent.permits_snapshot(snapshot) or not validate_snapshot(snapshot): return {}
	if id != "prior" and (snapshot.native.has("chapter_map") or int(snapshot.native.chapter) != ChapterMap.CHECKPOINTS[id][1] or ChapterMap.current_stop(snapshot) != id): return {}
	_clear_transient_save_fields(snapshot)
	_sanitize_runtime_resume(snapshot)
	return snapshot

func begin_chapter_replay(id: String) -> bool:
	if is_chapter_replaying() or id == "prior" or story_input_locked(): return false
	var destination := chapter_map_destination(id)
	if destination.is_empty() or not save_game(): return false
	_replay_formal = d
	_replay_formal_objective = objective()
	_replay_save_path = SAVE_PATH
	_replay_base_digest = _digest_save_bytes(_read_save_bytes(SAVE_PATH))
	if _replay_base_digest.is_empty():
		_clear_chapter_replay()
		return false
	destination.native.settings = d.native.settings.duplicate(true)
	var records: Dictionary = ChapterMap.data(d).records
	var earned := ChapterMap.statuses(destination)
	destination.native.chapter_map = {"records": {}, "previous": ""}
	for key: String in records:
		if earned.get(key) == "seen": destination.native.chapter_map.records[key] = records[key]
	_set_chapter_map_state(destination)
	return true

func return_from_chapter_replay() -> bool:
	if not is_chapter_replaying(): return false
	var original := _replay_formal
	_clear_chapter_replay()
	_set_chapter_map_state(original)
	return true

func _chapter_replay_can_apply() -> bool:
	return is_chapter_replaying() and int(d.native.chapter) <= 2 and not story_input_locked()

func chapter_map_rewrite_preview() -> Dictionary:
	if not _chapter_replay_can_apply(): return {}
	var before := ChapterMap.statuses(_replay_formal)
	var after := ChapterMap.statuses(d)
	var lost := PackedStringArray()
	for id: String in ChapterMap.CHECKPOINTS:
		if before.get(id) in ["ready","seen"] and after.get(id) == "future":
			lost.append(ChapterMap.CHECKPOINTS[id][0])
	var stop := ChapterMap.current_stop(d)
	return {"destination": ChapterMap.CHECKPOINTS[stop][0], "lost": lost}

func adopt_chapter_replay() -> bool:
	if not _chapter_replay_can_apply() or SAVE_PATH != _replay_save_path or _digest_save_bytes(_read_save_bytes(SAVE_PATH)) != _replay_base_digest: return false
	var old := _replay_formal.duplicate(true)
	if old.native.has("chapter_map"): old.native.chapter_map.previous = ""
	_clear_transient_save_fields(old)
	var receipt := ChapterMap.encode(old)
	if receipt.is_empty(): return false
	var candidate := d.duplicate(true)
	candidate.native.chapter_map = ChapterMap.data(candidate)
	candidate.native.chapter_map.previous = receipt
	var replay := d
	var original := _replay_formal
	_replay_formal = {}
	d = candidate
	if not save_game():
		d = replay
		_replay_formal = original
		return false
	_clear_chapter_replay()
	_set_chapter_map_state(candidate)
	return true

func restore_chapter_map_prior() -> bool:
	if is_chapter_replaying() or story_input_locked(): return false
	var candidate := chapter_map_destination("prior")
	if candidate.is_empty(): return false
	candidate.native.settings = d.native.settings.duplicate(true)
	var previous := d
	d = candidate
	if not save_game():
		d = previous
		return false
	_set_chapter_map_state(candidate)
	return true

func _set_chapter_map_state(snapshot: Dictionary) -> void:
	d = snapshot
	_invalidate_progressive_activities()
	story_reset.emit()
	changed.emit()

func begin_preview(chapter: int, scene: String = "") -> void:
	if not developer_tools_available() or is_chapter_replaying(): return
	if not developer_mode: formal_snapshot = d.duplicate(true)
	developer_mode = true
	d = initial()
	d.native.chapter = chapter
	d.native.page = "phone_home"
	d.native.scene = scene
	story_reset.emit()
	changed.emit()

func restore_formal() -> void:
	if not developer_mode: return
	d = formal_snapshot.duplicate(true)
	developer_mode = false
	formal_snapshot = {}
	story_reset.emit()
	changed.emit()

func developer_checkpoints() -> Array:
	if not developer_tools_available(): return []
	return game_architecture().get_utility("Content").developer_checkpoints()

func begin_checkpoint(id: String) -> bool:
	if not developer_tools_available() or is_chapter_replaying(): return false
	for checkpoint in developer_checkpoints():
		if str(checkpoint.id) != id: continue
		if not developer_mode: formal_snapshot = d.duplicate(true)
		developer_mode = true
		d = merge_defaults(initial(),checkpoint.state)
		d.native.chapter = 4 if id.begins_with("c4") else 3 if id.begins_with("c3") else 2 if id.begins_with("c2") else 1
		d.native.scene = str(d.rpgScene) if d.runtimeMode == "rpg" else ""
		d.native.page = str(d.currentScene)
		var aliases := {"library":"library_app","timeline_recovery":"c35_recovery","voice_memos":"c35_voice","ending":"ending"}
		d.native.page = aliases.get(d.native.page,d.native.page)
		if int(d.native.chapter) == 4: d.native.page = "c4_notes"
		elif int(d.native.chapter) == 3:
			d.native.page = "c3_canteen" if d.rpgScene == "canteen_interior" else "c3_theater" if d.rpgScene == "theater_interior" else "c3_lake" if d.rpgScene == "qizhen_lake" else d.native.page
		if int(d.native.chapter) == 4: d.native.mode = d.chapter4.mode
		elif int(d.native.chapter) == 3:
			d.native.mode = d.canteenHunt.mode if d.rpgScene == "canteen_interior" else d.theaterHunt.mode if d.rpgScene == "theater_interior" else d.qizhenLake.mode
		d.native["checkpoint_id"] = id
		story_reset.emit()
		changed.emit()
		return true
	return false
