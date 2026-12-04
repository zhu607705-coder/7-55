extends Control
## Independent scene chooser. An opening identity choice commits through State.
const STORY_SCENE := "res://scenes/main.tscn"
const DeveloperTools = preload("res://scripts/developer_tools_policy.gd")
const ReleaseContent = preload("res://scripts/release_content_policy.gd")
const NativeUi = preload("res://scripts/ui/native_ui_theme.gd")
const Typography = preload("res://scripts/ui/native_typography.gd")
const UiMaterial = preload("res://scripts/ui/campus_ui_material.gd")
const PaperPanel = preload("res://scripts/ui/campus_paper_panel.gd")
const PaperInk = preload("res://scripts/ui/paper_ink_material.gd")
const CommunityPortal = preload("res://scripts/platform/community_portal.gd")
const DisplayGrade = preload("res://scripts/ui/phone_display_grade.gd")
const Protagonist := preload("res://scripts/protagonist_profile.gd")
const BUCT_SCENE := "res://campuses/buct/scenes/playable.tscn"
const HAIDIAN_SCENE := "res://campuses/buct_haidian/scenes/playable.tscn"
const CHANGPING_SCENE := "res://campuses/buct_changping/scenes/playable.tscn"
const FOLDED_SCENE := "res://scenes/chapter4_folded_chase_preview.tscn"
const ENDLESS_SCENE := "res://scenes/chapter4_endless_stair_preview.tscn"
const TREE_PILOT_SCENE := "res://campuses/buct_pilots/chaoyang/scenes/promenade.tscn"
var _entry_bridge:JavaScriptObject
var _entry_snapshot_left:=0.0
var _observe_callback: JavaScriptObject
var _published_snapshot: Dictionary = {}
var _controls_dirty := true
var _controls_snapshot: Array = []
var _digest_path := ""
var _digest_mtime := -1
var _digest_dirty := true
var _digest := ""
var flc_button: Button
var opening := false:
	set(value):
		opening = value
		_controls_dirty = true
var previews_open := false
var closing_preview := false
var preview_instance: Node
var preview_bar: CanvasLayer
var preview_menu: VBoxContainer
var preview_scroll: ScrollContainer
var preview_rows: VBoxContainer
var preview_status: Label
var preview_back: Button
var preview_button: Button
var subtitle: Label
var card: PanelContainer
var story_button: Button
var protagonist_picker: HBoxContainer
var protagonist_buttons: Array[Button] = []
var _protagonist_pending := ""
var _protagonist_save_path := ""
var community_button: Button
var account_button: Button
var community_note: Label
var save_label: Label
var restart_button: Button
var manage_button: Button
var campus_button: Button
var haidian_button: Button
var changping_button: Button
var content_scroll: ScrollContainer
var content: VBoxContainer
var title: Label
var detail: Label
var story_heading: Label
var campus_heading: Label
var title_rule: ColorRect
var brightness_grade: Control
var _content_cover_active := false
var _visible_before_content_cover := true
var _focus_before_content_cover: WeakRef
var _focus_behavior_before_content_cover: int
var _layout_key: Array = []
var _layout_density := 0
var _applied_layout_density := -1

func _ready() -> void:
	set_meta("paper_ink_scope",true)
	# Activity owners already finish their save handshake before returning here.
	# No Main close-request listener survives this independent chooser.
	get_tree().auto_accept_quit=true
	mouse_filter=Control.MOUSE_FILTER_IGNORE
	# Preserve established direct-entry launch arguments for QA and story recovery.
	if not get_tree().root.has_meta("entry_arguments_consumed"):
		get_tree().root.set_meta("entry_arguments_consumed",true)
		for argument in OS.get_cmdline_user_args():
			var qa_argument:=argument in ["--fresh","--screenshot"] or argument.begins_with("--preview=") or argument.begins_with("--checkpoint=") or argument.begins_with("--page=")
			if argument=="--story" or (DeveloperTools.available() and qa_argument):
				open_story.call_deferred()
	theme=NativeUi.make_theme(Typography.body_font(),20,18)
	# This is a cropped view of the existing first-chapter dorm artwork, not
	# another world map. It is already in the core pack before chapter loading.
	var background:=TextureRect.new()
	background.name="EntryDormBackdrop"
	background.mouse_filter=Control.MOUSE_FILTER_IGNORE
	background.expand_mode=TextureRect.EXPAND_IGNORE_SIZE
	background.stretch_mode=TextureRect.STRETCH_KEEP_ASPECT_COVERED
	var dorm:Texture2D=load("res://assets/rpg/interiors/dorm_hub.png")
	if dorm!=null:
		var crop:=AtlasTexture.new();crop.atlas=dorm;crop.region=Rect2(0,0,941,941)
		background.texture=crop
	background.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT);add_child(background)
	# The entrance uses the source room's natural colors. The opaque paper
	# card supplies text contrast without darkening the entire first screen.
	card=PaperPanel.new();add_child(card)
	var style:=UiMaterial.panel_style("paper",{},Vector2(28,24))
	card.set_meta("tactile_paper_ink",true)
	style.bg_color=PaperInk.PAPER;style.border_color=Color.TRANSPARENT
	style.set_corner_radius_all(2);style.anti_aliasing=true
	style.shadow_color=Color(PaperInk.INK,0.48);style.shadow_size=1;style.shadow_offset=Vector2(3,4)
	card.add_theme_stylebox_override("panel",style)
	content_scroll=ScrollContainer.new();content_scroll.name="EntryContentScroll"
	content_scroll.horizontal_scroll_mode=ScrollContainer.SCROLL_MODE_DISABLED
	content_scroll.follow_focus=true;card.add_child(content_scroll)
	content=VBoxContainer.new();content.add_theme_constant_override("separation",18)
	content.size_flags_horizontal=Control.SIZE_EXPAND_FILL;content_scroll.add_child(content)
	title=Label.new();title.text="7:55";Typography.apply_display(title)
	title.add_theme_font_size_override("font_size",64);title.add_theme_color_override("font_color",UiMaterial.NAVY);content.add_child(title)
	title_rule=ColorRect.new();title_rule.color=UiMaterial.CORAL
	title_rule.custom_minimum_size=Vector2(48,2);title_rule.size_flags_horizontal=Control.SIZE_SHRINK_BEGIN
	title_rule.mouse_filter=Control.MOUSE_FILTER_IGNORE;content.add_child(title_rule)
	subtitle=Label.new();subtitle.text="选择入口";subtitle.add_theme_color_override("font_color",UiMaterial.WOOD);content.add_child(subtitle)
	story_heading=_section_title("主线故事");content.add_child(story_heading)
	_build_protagonist_picker()
	story_button=_button("进入主线故事",open_story);story_button.name="ContinueStory";story_button.set_meta("tactile_paper_ink",true);content.add_child(story_button)
	NativeUi.apply_button(story_button,UiMaterial.NAVY,UiMaterial.PAPER,UiMaterial.NAVY,0,1,20)
	_paper_focus(story_button)
	detail=Label.new();detail.text="" if ReleaseContent.story_only() else "不影响主线进度"
	if not ReleaseContent.chapter_available(3):
		detail.text=ReleaseContent.CHAPTER_LIMIT_NOTICE
		detail.autowrap_mode=TextServer.AUTOWRAP_WORD_SMART
	detail.name="ChapterAvailabilityNotice"
	detail.add_theme_font_size_override("font_size",17);detail.add_theme_color_override("font_color",Color("665e52"));content.add_child(detail)
	detail.visible=not detail.text.is_empty()
	if OS.has_feature("web"):
		save_label=Label.new();save_label.autowrap_mode=TextServer.AUTOWRAP_WORD_SMART;save_label.add_theme_font_size_override("font_size",14);content.add_child(save_label)
		var save_row:=HBoxContainer.new();save_row.add_theme_constant_override("separation",8);content.add_child(save_row)
		restart_button=_button("重新开始",CloudSaves.request_restart);restart_button.name="RestartStory";restart_button.size_flags_horizontal=Control.SIZE_EXPAND_FILL;save_row.add_child(restart_button)
		manage_button=_button("存档管理",CloudSaves.show_manager);manage_button.name="ManageStorySaves";manage_button.size_flags_horizontal=Control.SIZE_EXPAND_FILL;save_row.add_child(manage_button)
		CloudSaves.status_changed.connect(_sync_cloud_controls);_sync_cloud_controls()
	else:
		_sync_protagonist_picker()
	if CommunityPortal.available():
		var community_row:=HBoxContainer.new();community_row.add_theme_constant_override("separation",8);content.add_child(community_row)
		community_button=_button("共创平台 ↗",CommunityPortal.open_community);community_button.name="OpenCommunity"
		community_button.size_flags_horizontal=Control.SIZE_EXPAND_FILL;community_row.add_child(community_button)
		account_button=_button("玩家账号",CommunityPortal.open_account);account_button.name="OpenPlayerAccount";account_button.size_flags_horizontal=Control.SIZE_EXPAND_FILL;community_row.add_child(account_button)
		community_note=Label.new();community_note.text="分享经历 · 反馈卡点 · 看制作进展"
		community_note.autowrap_mode=TextServer.AUTOWRAP_WORD_SMART;community_note.add_theme_color_override("font_color",UiMaterial.WOOD);content.add_child(community_note)
	flc_button=_button("未来学习中心 · 自由探索",open_flc);flc_button.name="OpenFutureLearningCenter";flc_button.set_meta("tactile_paper_ink",true);content.add_child(flc_button)
	if OS.has_feature("web"): flc_button.disabled=CloudSaves.chapter_locked
	if not State.save_compatibility_error.is_empty():
		story_button.disabled=true;flc_button.disabled=true
		detail.autowrap_mode=TextServer.AUTOWRAP_WORD_SMART
		detail.text=State.save_compatibility_error;detail.visible=true
	_paper_focus(flc_button)
	if ReleaseContent.campuses_available():
		campus_heading=_section_title("独立校园漫游");content.add_child(campus_heading)
		content.move_child(campus_heading,detail.get_index())
		campus_button=_button("朝阳校园漫游",open_campus);campus_button.name="OpenBuctCampus";content.add_child(campus_button)
		haidian_button=_button("海淀校园漫游",open_haidian);haidian_button.name="OpenBuctHaidian";content.add_child(haidian_button)
		changping_button=_button("昌平校园漫游",open_changping);changping_button.name="OpenBuctChangping";content.add_child(changping_button)
	if DeveloperTools.available():
		preview_button=_button("动画与原型预览",open_previews);preview_button.name="OpenPrototypePreviews";content.add_child(preview_button)
	if DeveloperTools.available(): _build_preview_menu()
	Typography.apply_body_text_tree(content)
	if is_instance_valid(preview_menu): Typography.apply_body_text_tree(preview_menu)
	Typography.apply_display(title)
	resized.connect(_layout);card.minimum_size_changed.connect(_layout.call_deferred)
	content.minimum_size_changed.connect(_layout.call_deferred)
	_layout.call_deferred();story_button.grab_focus()
	# The independent entrance uses the same neutral anchor as a fresh phone:
	# authored composition unchanged, rather than an always-on maximum lift.
	brightness_grade=DisplayGrade.new();brightness_grade.name="EntryDisplayGrade";brightness_grade.z_index=201
	add_child(brightness_grade);brightness_grade.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	brightness_grade.set_strength(0.0)
	WebContent.blocking_changed.connect(_sync_content_cover)
	_sync_content_cover(WebContent.is_blocking())
	State.snapshot_saved.connect(_invalidate_digest)
	State.changed.connect(_invalidate_digest)
	CloudSaves.status_changed.connect(_invalidate_digest)
	for button: Button in _snapshot_buttons():
		if is_instance_valid(button):
			button.item_rect_changed.connect(_invalidate_controls)
			button.visibility_changed.connect(_invalidate_controls)
			button.toggled.connect(func(_pressed: bool): _invalidate_controls())
	card.item_rect_changed.connect(_invalidate_controls)
	content.item_rect_changed.connect(_invalidate_controls)
	detail.item_rect_changed.connect(_invalidate_controls)
	detail.visibility_changed.connect(_invalidate_controls)
	content_scroll.get_v_scroll_bar().value_changed.connect(func(_value: float): _invalidate_controls())
	if OS.has_feature("web"):
		JavaScriptBridge.eval("""(()=>{
			let data='{}', observed=-1;
			const bridge={frame:-1, observe:null, publish:raw=>{data=raw}};
			Object.defineProperty(window,'__GODOT_755__',{configurable:true,value:Object.freeze({snapshot:()=>{
				if(bridge.observe && observed!==bridge.frame){bridge.observe();observed=bridge.frame;}
				const value=JSON.parse(data);
				if(bridge.frame>=0)value.sampleFrame=bridge.frame;
				return value;
			}})});
			window.__FLC_ENTRY_READONLY__=bridge;
		})()""",true)
		_entry_bridge=JavaScriptBridge.get_interface("__FLC_ENTRY_READONLY__")
		# Publish readiness and its receipt together; never expose a bare entry flag.
		_entry_bridge.publish(JSON.stringify(entry_snapshot()))
		_observe_callback = JavaScriptBridge.create_callback(_observe_entry)
		_entry_bridge.observe = _observe_callback
		JavaScriptBridge.eval("delete window.__FLC_ENTRY_READONLY__",true)

# WebContent owns a separate opaque CanvasLayer. Stop drawing this chooser
# beneath it, but leave processing and the read-only snapshot publisher alive.
func _sync_content_cover(blocking: bool) -> void:
	if blocking == _content_cover_active: return
	_content_cover_active = blocking
	if blocking:
		_visible_before_content_cover = visible
		var focused := get_viewport().gui_get_focus_owner()
		_focus_before_content_cover = weakref(focused) if focused != null and is_ancestor_of(focused) else null
		_focus_behavior_before_content_cover = focus_behavior_recursive
		focus_behavior_recursive = Control.FOCUS_BEHAVIOR_DISABLED
		hide()
	else:
		focus_behavior_recursive = _focus_behavior_before_content_cover
		visible = _visible_before_content_cover
		var focused: Control = _focus_before_content_cover.get_ref() if _focus_before_content_cover != null else null
		_focus_before_content_cover = null
		# A separate manager may have taken focus during loading. Do not steal it.
		var current_focus := get_viewport().gui_get_focus_owner()
		if is_instance_valid(focused) and focused.is_visible_in_tree() and (current_focus == null or not current_focus.is_visible_in_tree()):
			focused.grab_focus()

func _invalidate_digest() -> void:
	_digest_dirty = true

func _entry_save_digest() -> String:
	if State.SAVE_PATH == State._save_receipt_path and not State._save_receipt_digest.is_empty():
		return State._save_receipt_digest
	# Only an explicit observation checks the fallback file. There is no disk
	# poll in _process; the receipt path needs no filesystem call at all.
	var path := State.SAVE_PATH
	var exists := FileAccess.file_exists(path)
	var mtime := FileAccess.get_modified_time(path) if exists else -1
	if _digest_dirty or path != _digest_path or mtime != _digest_mtime:
		_digest = FileAccess.get_sha256(path) if exists else ""
		_digest_path = path
		_digest_mtime = mtime
		_digest_dirty = false
	return _digest

func _invalidate_controls() -> void:
	_controls_dirty = true

func _snapshot_buttons() -> Array[Button]:
	var entry_buttons: Array[Button] = [story_button,flc_button,campus_button,haidian_button,changping_button,preview_button]
	entry_buttons.append_array(protagonist_buttons)
	if not ReleaseContent.chapter_available(3): entry_buttons.append_array([restart_button,manage_button])
	return entry_buttons

func _read_controls() -> Array:
	if not _controls_dirty: return _controls_snapshot
	var controls: Array = []
	for button: Button in _snapshot_buttons():
		if not is_instance_valid(button) or not button.is_visible_in_tree():continue
		var rect:=button.get_global_rect()
		controls.append({"name":str(button.name),"text":button.text,"type":"Button","disabled":button.disabled or opening,"pressed":button.button_pressed,"rect":{"x":rect.position.x,"y":rect.position.y,"width":rect.size.x,"height":rect.size.y}})
	if not ReleaseContent.chapter_available(3) and detail.is_visible_in_tree():
		var rect := detail.get_global_rect()
		controls.append({"name":str(detail.name),"text":detail.text,"type":"Label","disabled":false,"rect":{"x":rect.position.x,"y":rect.position.y,"width":rect.size.x,"height":rect.size.y}})
	_controls_snapshot = controls
	_controls_dirty = false
	return controls

func entry_snapshot()->Dictionary:
	var bounds:=get_viewport_rect()
	return {"entry":true,"savePersistence":get_tree().root.get_meta("flc_exit_receipt",{}).duplicate(true),"saveDigest":_entry_save_digest(),"engine":"Godot","sampleFrame":Engine.get_process_frames(),"visibleControls":_read_controls().duplicate(true),"viewport":{"x":bounds.position.x,"y":bounds.position.y,"width":bounds.size.x,"height":bounds.size.y},"content":WebContent.read_snapshot()}

func _observe_entry(_args: Array) -> void:
	# JS transport progress has no native change signal. Read it on demand,
	# at most once per heartbeat, rather than serializing it on every tick.
	var snapshot := entry_snapshot()
	_entry_bridge.frame = snapshot.sampleFrame
	_published_snapshot.sampleFrame = snapshot.sampleFrame
	if snapshot != _published_snapshot:
		_entry_bridge.publish(JSON.stringify(snapshot))
		_published_snapshot = snapshot

func _process(dt:float)->void:
	if _entry_bridge==null:return
	_entry_snapshot_left-=dt
	if _entry_snapshot_left<=0:
		_entry_snapshot_left=.1
		_entry_bridge.frame=Engine.get_process_frames()

func _exit_tree()->void:
	if WebContent.blocking_changed.is_connected(_sync_content_cover):
		WebContent.blocking_changed.disconnect(_sync_content_cover)
	if _content_cover_active:
		focus_behavior_recursive = _focus_behavior_before_content_cover
		visible = _visible_before_content_cover
		_content_cover_active = false
	_focus_before_content_cover = null
	if _entry_bridge!=null:
		_entry_bridge.observe = null
		_observe_callback = null
		JavaScriptBridge.eval("if(window.__GODOT_755__?.snapshot?.().entry)delete window.__GODOT_755__",true)
		_entry_bridge=null

func _button(text: String, action: Callable) -> Button:
	var result:=Button.new();result.text=text;result.custom_minimum_size.y=58
	Typography.apply_body(result)
	NativeUi.apply_button(result,UiMaterial.PAPER,UiMaterial.INK,UiMaterial.PAPER_EDGE,0,1,18)
	result.clip_text=true;result.text_overrun_behavior=TextServer.OVERRUN_TRIM_ELLIPSIS
	result.pressed.connect(action)
	return result

func _section_title(text: String) -> Label:
	var label:=Label.new();label.text=text
	label.add_theme_font_size_override("font_size",20);label.add_theme_color_override("font_color",UiMaterial.NAVY)
	return label

func _build_protagonist_picker() -> void:
	protagonist_picker = HBoxContainer.new()
	protagonist_picker.name = "OpeningProtagonistPicker"
	protagonist_picker.add_theme_constant_override("separation", 8)
	content.add_child(protagonist_picker)
	var group := ButtonGroup.new()
	for entry in [
		[Protagonist.MALE, "男主角", "ChooseMaleProtagonist", "res://assets/native/library_animation_20261105/player_down_idle.png"],
		[Protagonist.FEMALE, "女主角", "ChooseFemaleProtagonist", Protagonist.FEMALE_ROOT + "player_down_idle.png"],
	]:
		var option := _button(entry[1], _choose_protagonist.bind(entry[0]))
		option.name = entry[2]
		option.toggle_mode = true
		option.button_group = group
		option.set_meta("tactile_exempt", true)
		option.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		var selected_style := NativeUi.box(Color("e0e8ed"), UiMaterial.NAVY, 2, 2, Vector2(8, 5))
		option.add_theme_stylebox_override("normal", NativeUi.box(UiMaterial.PAPER, UiMaterial.PAPER_EDGE, 1, 2, Vector2(8, 5)))
		option.add_theme_stylebox_override("hover", NativeUi.box(Color("ece9db"), UiMaterial.NAVY, 1, 2, Vector2(8, 5)))
		option.add_theme_stylebox_override("pressed", selected_style)
		option.add_theme_stylebox_override("hover_pressed", selected_style)
		option.icon = load(entry[3]) if ResourceLoader.exists(entry[3]) else null
		option.expand_icon = true
		for color_key in ["icon_normal_color", "icon_hover_color", "icon_pressed_color", "icon_hover_pressed_color", "icon_focus_color"]:
			option.add_theme_color_override(color_key, Color.WHITE)
		option.texture_filter = CanvasItem.TEXTURE_FILTER_NEAREST
		_paper_focus(option)
		protagonist_picker.add_child(option)
		protagonist_buttons.append(option)
	var male := protagonist_buttons[0]
	var female := protagonist_buttons[1]
	male.focus_neighbor_right = male.get_path_to(female)
	female.focus_neighbor_left = female.get_path_to(male)

func _choose_protagonist(variant: String) -> void:
	_protagonist_pending = variant
	_sync_protagonist_picker()

func _sync_protagonist_picker() -> void:
	_invalidate_controls()
	if _protagonist_save_path != State.SAVE_PATH:
		_protagonist_save_path = State.SAVE_PATH
		_protagonist_pending = ""
	var can_choose := State.save_compatibility_error.is_empty() and State.at_unstarted_opening() and (not OS.has_feature("web") or CloudSaves.can_enter())
	protagonist_picker.visible = can_choose
	story_heading.text = "选择主角" if can_choose else "主线故事"
	story_button.focus_neighbor_top = story_button.get_path_to(protagonist_buttons[0]) if can_choose else NodePath()
	var selected := _protagonist_pending if not _protagonist_pending.is_empty() else Protagonist.variant(State.d)
	for index in protagonist_buttons.size():
		var variant: String = Protagonist.VARIANTS[index]
		var option := protagonist_buttons[index]
		var active := variant == selected
		var caption := "女主角" if variant == Protagonist.FEMALE else "男主角"
		option.focus_neighbor_bottom = option.get_path_to(story_button)
		option.set_pressed_no_signal(active)
		option.text = caption + " · 已选" if active else caption
	_layout.call_deferred()

func _paper_focus(button: Button) -> void:
	var focus:=StyleBoxFlat.new();focus.bg_color=Color.TRANSPARENT
	focus.border_color=PaperInk.FOCUS;focus.set_border_width_all(2);focus.set_corner_radius_all(2)
	button.add_theme_stylebox_override("focus",focus)

func _layout() -> void:
	_invalidate_controls()
	if not is_inside_tree() or not is_instance_valid(card) or not card.visible:return
	var available:=get_viewport_rect().size
	var width:=minf(640 if previews_open else 460,available.x-32)
	var layout_key:=[available,previews_open,protagonist_picker.visible,detail.text,
		save_label.text if is_instance_valid(save_label) else "",content.get_child_count()]
	var layout_changed:=layout_key!=_layout_key
	if layout_changed:
		_layout_key=layout_key
		_layout_density=2 if available.y<420 else 1 if available.y<740 else 0
	var content_height:=0.0
	var edge:=12.0
	# Opening identity, account and save notices change the actual content height.
	# Use the existing smaller layouts before resorting to scrolling; viewport
	# height alone no longer predicts whether the last entry remains reachable.
	# Keep the chosen density during Container minimum-size notifications. Trying
	# the larger density again would schedule another shrink notification forever.
	for candidate in range(_layout_density,3):
		_layout_density=candidate
		if layout_changed or candidate!=_applied_layout_density:
			_apply_layout_density(candidate)
			_applied_layout_density=candidate
			layout_changed=false
			protagonist_picker.update_minimum_size()
			content.update_minimum_size()
		edge=4.0 if candidate==2 else 12.0
		content_height=content.get_combined_minimum_size().y
		var margins:=card.get_theme_stylebox("panel").get_minimum_size().y
		if previews_open or content_height+margins<=available.y-edge*2:break
	var panel_margins:=card.get_theme_stylebox("panel").get_minimum_size().y
	content_scroll.custom_minimum_size.y=maxf(0,minf(content_height,available.y-edge*2-panel_margins))
	if previews_open:
		preview_scroll.custom_minimum_size=Vector2(0,maxf(90,minf(540,available.y-210)))
	card.size=Vector2(width,0)
	# Large windows reveal the source room at left; narrow screens retain a
	# centered, bounded card. No artwork or button uses non-uniform scaling.
	var x:float=(available.x-width)/2
	if available.x>=1100 and not previews_open:x=available.x-width-available.x*0.08
	card.position=Vector2(x,maxf(edge,(available.y-card.get_combined_minimum_size().y)/2))

func _apply_layout_density(density:int) -> void:
	var compact:=density>=1
	var short_window:=density>=2
	content.add_theme_constant_override("separation",2 if short_window else 6 if compact else 14)
	title.add_theme_font_size_override("font_size",24 if short_window else 40 if compact else 64)
	# Short landscape windows keep every 44px entry, not redundant group copy.
	story_heading.visible=not short_window
	if is_instance_valid(campus_heading):campus_heading.visible=not short_window
	if detail.text in ["", "不影响主线进度"]:detail.visible=not short_window and not ReleaseContent.story_only()
	story_heading.add_theme_font_size_override("font_size",14 if short_window else 17 if compact else 20)
	if is_instance_valid(campus_heading):campus_heading.add_theme_font_size_override("font_size",14 if short_window else 17 if compact else 20)
	detail.add_theme_font_size_override("font_size",13 if short_window else 15 if compact else 17)
	if is_instance_valid(community_note):
		community_note.visible = not short_window
		community_note.add_theme_font_size_override("font_size",13 if compact else 15)
	if is_instance_valid(save_label):
		save_label.visible = not short_window or not CloudSaves.ready_for_play
	subtitle.visible=not short_window and not protagonist_picker.visible
	title_rule.visible=not short_window
	for option in protagonist_buttons:
		option.custom_minimum_size.y = 44 if short_window else 104 if compact else 132
		option.icon_alignment = HORIZONTAL_ALIGNMENT_LEFT if short_window else HORIZONTAL_ALIGNMENT_CENTER
		option.vertical_icon_alignment = VERTICAL_ALIGNMENT_CENTER if short_window else VERTICAL_ALIGNMENT_TOP
		option.add_theme_constant_override("icon_max_width", 22 if short_window else 52 if compact else 72)
		option.add_theme_font_size_override("font_size", 16 if compact else 18)
	for button: Button in [story_button,flc_button,restart_button,manage_button,community_button,account_button,campus_button,haidian_button,changping_button,preview_button]:
		if is_instance_valid(button):
			button.custom_minimum_size.y=44 if compact else 58
			button.add_theme_font_size_override("font_size",16 if compact else 20 if button==story_button else 18)
	var panel_style: StyleBoxFlat=card.get_theme_stylebox("panel")
	panel_style.content_margin_top=8 if short_window else 12 if compact else 28
	panel_style.content_margin_bottom=8 if short_window else 12 if compact else 28

func _build_preview_menu() -> void:
	if not DeveloperTools.available(): return
	preview_menu=VBoxContainer.new();preview_menu.visible=false
	preview_menu.add_theme_constant_override("separation",10);card.add_child(preview_menu)
	var heading:=Label.new();heading.text="动画与原型预览"
	heading.add_theme_font_size_override("font_size",26);heading.add_theme_color_override("font_color",UiMaterial.NAVY);preview_menu.add_child(heading)
	preview_back=_button("返回入口",close_previews);preview_back.name="ClosePrototypePreviews";preview_back.custom_minimum_size.y=44;preview_menu.add_child(preview_back)
	preview_scroll=ScrollContainer.new();preview_scroll.horizontal_scroll_mode=ScrollContainer.SCROLL_MODE_DISABLED
	preview_scroll.size_flags_horizontal=Control.SIZE_EXPAND_FILL;preview_menu.add_child(preview_scroll)
	preview_rows=VBoxContainer.new();preview_rows.size_flags_horizontal=Control.SIZE_EXPAND_FILL
	preview_rows.add_theme_constant_override("separation",10);preview_scroll.add_child(preview_rows)
	_add_preview("折叠楼梯与手机灯","四跑追逐、保安手电和手机近身照明",_open_preview.bind(FOLDED_SCENE))
	_add_preview("无尽楼梯","十二跑楼梯与快慢保安追逐",_open_preview.bind(ENDLESS_SCENE))
	if ReleaseContent.campuses_available():
		_add_preview("朝阳双树与学生","独立分层树冠、暖棕树干、四向学生与导览",_open_preview.bind(TREE_PILOT_SCENE))
	_add_preview("启真湖追逐","独立工程，在新窗口打开",_launch_example.bind("examples/qizhen_playable_chase"))
	_add_preview("启真湖大地图","独立工程，在新窗口打开",_launch_example.bind("examples/qizhen_large_world"))
	_add_preview("Blender 楼梯","独立工程，在新窗口打开",_launch_example.bind("examples/blender_stair_sample/preview"))
	_add_preview("Blender 启真湖近岸","划离平台、取回防水袋与系泊；新窗口打开",_launch_example.bind("examples/qizhen_blender_nearshore/preview"))
	_add_preview("早期剧院空间实验","保留原始空间迁移实验；新窗口打开",_launch_example.bind("examples/legacy_godot_theater/godot-port"))
	preview_status=Label.new();preview_status.text="预览独立于剧情，完成样例不推进章节。"
	preview_status.autowrap_mode=TextServer.AUTOWRAP_WORD_SMART;preview_status.add_theme_font_size_override("font_size",15)
	preview_status.add_theme_color_override("font_color",Color("665e52"));preview_rows.add_child(preview_status)

func _add_preview(text: String, description: String, action: Callable) -> void:
	var button:=_button(text,action);preview_rows.add_child(button)
	var label:=Label.new();label.text=description;label.autowrap_mode=TextServer.AUTOWRAP_WORD_SMART
	label.add_theme_font_size_override("font_size",15);label.add_theme_color_override("font_color",Color("665e52"));preview_rows.add_child(label)

func open_previews() -> void:
	if not DeveloperTools.available() or opening:return
	previews_open=true;content.hide();content_scroll.hide();preview_menu.show();_layout.call_deferred();preview_back.grab_focus()

func close_previews() -> void:
	if not DeveloperTools.available(): return
	previews_open=false;preview_menu.hide();content.show();content_scroll.show();_layout.call_deferred()
	_restore_chooser_focus.call_deferred()

func _restore_chooser_focus() -> void:
	# The hidden chooser was last sized before the preview panel replaced it.
	# Restore focus after its Containers have applied the bounded height again.
	await get_tree().process_frame
	if not is_inside_tree() or previews_open or opening or not card.is_visible_in_tree():return
	preview_button.grab_focus()
	content_scroll.ensure_control_visible(preview_button)

func _open_preview(path: String) -> void:
	if not DeveloperTools.available() or not ReleaseContent.scene_available(path) or opening or is_instance_valid(preview_instance):return
	var resource:=load(path) as PackedScene
	if resource==null:
		preview_status.text="预览资源暂不可用："+path
		return
	preview_instance=resource.instantiate()
	if preview_instance.has_signal("exited"):preview_instance.connect("exited",_close_preview)
	card.hide();add_child(preview_instance)
	preview_bar=CanvasLayer.new();preview_bar.layer=30;add_child(preview_bar)
	var back:=_button("返回预览目录",_request_preview_exit);back.custom_minimum_size=Vector2(168,44);back.position=Vector2(12,12)
	preview_bar.add_child(back)

func _request_preview_exit() -> void:
	if not is_instance_valid(preview_instance):return
	if preview_instance.has_method("_request_exit"):
		preview_instance.call("_request_exit")
	else:
		if preview_instance.has_method("_release_movement"):preview_instance.call("_release_movement")
		_close_preview()

func _close_preview() -> void:
	# Defer destruction but immediately stop callbacks; the preview's own exit
	# clears input/audio without quitting because the entry remains current_scene.
	if closing_preview or not is_instance_valid(preview_instance):return
	closing_preview=true
	preview_instance.process_mode=Node.PROCESS_MODE_DISABLED
	preview_instance.queue_free();preview_instance=null
	if is_instance_valid(preview_bar):preview_bar.queue_free();preview_bar=null
	closing_preview=false
	card.show();_layout.call_deferred();preview_back.grab_focus.call_deferred()

func _launch_example(relative_path: String) -> void:
	if not DeveloperTools.available(): return
	var repository:=ProjectSettings.globalize_path("res://").trim_suffix("/").get_base_dir()
	var project:=repository.path_join(relative_path)
	if not FileAccess.file_exists(project.path_join("project.godot")):
		preview_status.text="此安装包未附带独立工程。源码位置："+relative_path
		return
	if not OS.has_feature("editor"):
		preview_status.text="独立工程请用 Godot 编辑器打开："+relative_path
		return
	if relative_path.ends_with("legacy_godot_theater/godot-port") and not FileAccess.file_exists(project.path_join("generated/theater.json")):
		preview_status.text="剧院实验尚需导出素材，请按 examples/legacy_godot_theater/README.md 完成准备。"
		return
	var process:=OS.create_process(OS.get_executable_path(),PackedStringArray(["--path",project]))
	preview_status.text="已在独立窗口打开；关闭样例后可继续选择。" if process>0 else "暂时无法启动独立窗口。源码位置："+relative_path

func _unhandled_input(event: InputEvent) -> void:
	if not is_visible_in_tree(): return
	if event is InputEventKey and event.pressed and not event.echo and event.physical_keycode==KEY_ESCAPE and previews_open and not is_instance_valid(preview_instance):
		close_previews();get_viewport().set_input_as_handled()

func open_story() -> void:
	if opening or not State.save_compatibility_error.is_empty(): return
	if OS.has_feature("web") and not CloudSaves.can_enter(): CloudSaves.show_manager();return
	if State.at_unstarted_opening() and not _protagonist_pending.is_empty() and not State.choose_opening_protagonist(_protagonist_pending):
		_invalidate_controls()
		detail.text = "角色选择暂未保存，请重试。"
		detail.show()
		return
	_open(STORY_SCENE)

func _sync_cloud_controls() -> void:
	if not is_instance_valid(save_label): return
	_sync_protagonist_picker()
	save_label.text=CloudSaves.card_text()
	story_button.disabled=not CloudSaves.can_enter()
	if CloudSaves.chapter_locked:
		story_button.text = "当前存档暂不可继续"
	elif story_button.disabled:
		story_button.text = "正在读取存档…"
	elif not CloudSaves.has_save or State.at_unstarted_opening():
		story_button.text = "开始游戏"
	else:
		story_button.text = "继续游客游戏" if CloudSaves.member_id.is_empty() else "继续游戏"
	restart_button.disabled=not CloudSaves.ready_for_play;manage_button.disabled=not CloudSaves.ready_for_play
	if is_instance_valid(flc_button):flc_button.disabled=CloudSaves.chapter_locked

func open_flc() -> void:
	if not State.save_compatibility_error.is_empty(): return
	if OS.has_feature("web") and not CloudSaves.can_enter(): CloudSaves.show_manager();return
	if opening:return
	opening=true
	if OS.has_feature("web") and not await WebContent.ensure_families(["chapter2","flc_activity"],true):
		opening=false
		detail.visible=true;detail.text="已返回入口，可稍后再试。"
		return
	get_tree().root.set_meta("flc_entry_requested",true)
	var error:=get_tree().change_scene_to_file(STORY_SCENE)
	if error!=OK:
		get_tree().root.remove_meta("flc_entry_requested")
		opening=false;detail.visible=true;detail.text="暂时无法打开，请重试（%s）"%error

func open_campus() -> void:
	if not ReleaseContent.campuses_available():return
	_open(BUCT_SCENE)

func open_haidian() -> void:
	if not ReleaseContent.campuses_available():return
	_open(HAIDIAN_SCENE)

func open_changping() -> void:
	if not ReleaseContent.campuses_available():return
	_open(CHANGPING_SCENE)

func _open(path: String) -> void:
	if opening or not ReleaseContent.scene_available(path):return
	opening=true
	_change_scene.call_deferred(path)

func _change_scene(path: String) -> void:
	if not ReleaseContent.scene_available(path):
		opening=false
		return
	if OS.has_feature("web"):
		var ready: bool
		if path == STORY_SCENE: ready = await WebContent.ensure_state(State.d)
		else:
			var family := "campus_chaoyang" if path == BUCT_SCENE else "campus_haidian" if path == HAIDIAN_SCENE else "campus_changping"
			ready = await WebContent.ensure_families(["campus_shared", family])
		if not ready:
			opening = false
			return
	var error:=get_tree().change_scene_to_file(path)
	if error!=OK:
		opening=false
		detail.text="暂时无法打开，请重试（%s）"%error
