extends Control
const SelectedUi=preload("res://scripts/ui/selected_ui_theme.gd")
const WorldOverlay=preload("res://scripts/ui/world_overlay_layout.gd")
const DialogueLayout=preload("res://scripts/ui/selected_dialogue_layout.gd")
const CommunityPortal=preload("res://scripts/platform/community_portal.gd")
## Native phone and RPG shell. All story changes pass through State.
var phone: PanelContainer
var phone_page_margin: MarginContainer
var phone_content: VBoxContainer
var phone_padding: Control
var phone_chrome: Control
var phone_object_pickup: Control
var phone_document: Control
var phone_document_previous_focus: WeakRef
var control_center: Control
var control_builder: RefCounted
var inspected_item_id := ""
var inventory_gestures := preload("res://scripts/ui/inventory_gesture.gd").new()
var phone_scroll: ScrollContainer
var world_frame: PanelContainer
var world_view_slot: Control
var world: Control
var world_viewport: SubViewport
var world_view: SubViewportContainer
var world_surface_context: Array=[]
var status_label: Label
var title_label: Label
var quest_label: Label
var toast: Label
var toast_time := 0.0
const NoticeQueue=preload("res://scripts/ui/native_notice_queue.gd")
const StoryCaption=preload("res://scripts/presentation/c3_narrative_view.gd")
const NOTICE_LAYER := 110
var notice_queue=NoticeQueue.new()
var notice_surface:=""
var notice_world_revision:=-1
var story_caption_origin:=""
# Synchronous device actions own their existing operation row, not the notice FIFO.
var c3_device_action_depth:=0
var local_feedback_revision:=-1
var local_feedback_text:=""
var story_caption:Control
var phone_story_caption:Label
var story_caption_time:=0.0
var story_caption_surface:=""
class ShellStoryLine extends RefCounted:
	var text:=""
	var speaker:=""
	func snapshot()->Dictionary:return {"rawText":text,"text":text,"speaker":speaker}
var story_caption_line=ShellStoryLine.new()
var chapter_label: Label
var app_grid: GridContainer
var page_body: VBoxContainer
var c3_device_panel: Control
var object_focus: Node
var modal: Control
var modal_panel: Control
var modal_notice_slot: Control
var modal_previous_focus: WeakRef
# Room 302 alone replaces the shell with an opaque full-window studio.
var room302_studio: Control
var room302_shell_restore: Dictionary = {}
var room302_input_mode := "touch" if DisplayServer.is_touchscreen_available() else "keyboard"
var relayout_pending := false
var active_game: Control
var font: Font
var file_dialog: FileDialog
var export_mode := false
var save_progress_button: Button
var web_platform: Node
var _content_owns_tree_pause := false
var rebuild_pending := false
var backdrop: ColorRect
var _screenshot_requested := false
var _quit_requested := false
var game_viewport := Vector2(960,540)
# Retained name for existing activity/device callers. This now selects the
# single visible surface at every viewport, not only on mobile.
var mobile_world := false
var world_page_origin_scene := ""
var pending_library_reveal: Dictionary={}
var phone_scroll_page := ""
var phone_page_dirty := false
var phone_page_state: Dictionary={}
var mobile_back: Button
var phone_world_return: Button
var world_tasks: Button
var world_mode: Button
var voice_player: AudioStreamPlayer
var phone_builder: RefCounted
var later_phone_builder: RefCounted
const LATER_PHONE_BUILDER_SCRIPT: String="res://scripts/ui/chapter3_phone_pages.gd"
const LIBRARY_STORY_HOST_SCRIPT: String="res://scripts/presentation/library_story_host.gd"
const C3_SCENE_HOST_SCRIPT: String="res://scripts/presentation/c3_scene_host.gd"
const C3_NARRATIVE_HOST_SCRIPT: String="res://scripts/presentation/c3_narrative_host.gd"
var status_row: HBoxContainer
var phone_mode: Button
var header_row: HBoxContainer
var footer_row: HBoxContainer
var inventory_dock: PanelContainer
var inventory_buttons: HBoxContainer
var inventory_scroll: ScrollContainer
var inventory_dock_rect := Rect2()
var inventory_handle: Button
var compact_inventory_open := false
var world_bag_scene := ""
var world_bag_style: StyleBoxFlat
var compact_world_contract := false
var media_host: Node
var battery_prank: Control
var world_effect: Control
var capture_busy := false
var checkin_feedback_depth := 0
var audio_director: Node
var c3_scene_host: Control
var library_story_host: Control
var c3_narrative_host: Control
const CanteenObjective = preload("res://scripts/presentation/canteen_objective.gd")
const NativeJournalView = preload("res://scripts/ui/native_journal_view.gd")
const PhoneOverlayShell = preload("res://scripts/ui/phone_overlay_shell.gd")
var chapter4_time_feedback: Control
const PhotoBrightnessSession = preload("res://scripts/ui/photo_brightness_session.gd")
var photo_brightness_session = PhotoBrightnessSession.new()
const PhoneNotice = preload("res://scripts/ui/native_phone_notice.gd")
const NativeUi = preload("res://scripts/ui/native_ui_theme.gd")
const Typography = preload("res://scripts/ui/native_typography.gd")
const CampusMaterial = preload("res://scripts/ui/campus_ui_material.gd")
const NativeFileDialogTheme = preload("res://scripts/ui/native_file_dialog_theme.gd")
const INK := Color("14212a")
const PAPER := Color("f4f1e8")
const ACCENT := Color("c9e96e")
const BLUE := Color("267b9e")

var flc_entry_mode:=false
var mobile_surface_rotation := 0
var mobile_surface_managed := false

func _ready() -> void:
	set_meta("paper_ink_scope",true)
	mobile_surface_managed = OS.has_feature("web") and DisplayServer.is_touchscreen_available()
	if mobile_surface_managed:
		set_anchors_preset(Control.PRESET_TOP_LEFT)
		get_viewport().size_changed.connect(_layout)
	else:
		resized.connect(_layout)
	flc_entry_mode=bool(get_tree().root.get_meta("flc_entry_requested",false))
	if flc_entry_mode:
		get_tree().root.remove_meta("flc_entry_requested")
		# Optional exploration has no background story/phone session to advance.
		get_tree().auto_accept_quit=false
		get_tree().root.close_requested.connect(_request_quit)
		await _open_game_now({"kind":"future_learning_center","script":"res://scripts/games/future_learning_center/view.gd","return_to_entry":true})
		if not is_instance_valid(active_game):
			get_tree().change_scene_to_file("res://scenes/entry.tscn")
			return
		if OS.has_feature("web"):
			web_platform=preload("res://scripts/platform/web_platform.gd").new()
			web_platform.name="WebPlatform";add_child(web_platform);web_platform.setup(self,State)
		return
	if OS.has_feature("web") and not await WebContent.ensure_state(State.d): return
	# Let native audio owners retire their mixer-thread playbacks before exit.
	get_tree().auto_accept_quit = false
	get_tree().root.close_requested.connect(_request_quit)
	font = load("res://scripts/ui/native_typography.gd").body_font()
	# Keep the non-phone inherited text size. Phone and modal roles are scoped.
	theme = NativeUi.make_theme(Typography.body_font(),18,18)
	_build_shell()
	phone.minimum_size_changed.connect(_schedule_layout)
	State.changed.connect(_schedule_refresh)
	State.action_completed.connect(_on_controller_page_intent)
	State.feedback.connect(_feedback)
	State.game_requested.connect(_open_game)
	State.narrative_requested.connect(_open_narrative)
	State.audio_requested.connect(_play_audio)
	State.media_requested.connect(_apply_media)
	State.world_effect_requested.connect(_open_world_effect)
	State.capture_requested.connect(_capture_world)
	State.battery_reserve_used.connect(func(percent: int):
		if is_instance_valid(battery_prank): battery_prank.consume_reserve(percent)
	)
	State.story_reset.connect(_reset_runtime_presentations)
	_setup_runtime_hosts()
	_restore_shell_surface()
	_refresh()
	_layout()
	_resume_world_activity.call_deferred()
	_resume_recovered_replay.call_deferred()
	_focus_world_surface.call_deferred()
	if OS.has_feature("web"):
		web_platform = preload("res://scripts/platform/web_platform.gd").new()
		web_platform.name = "WebPlatform"
		add_child(web_platform)
		web_platform.import_finished.connect(_feedback)
		web_platform.chapter_import_blocked.connect(_show_chapter_import_blocked)
		web_platform.save_feedback.connect(_on_web_save_feedback)
		web_platform.display_feedback.connect(_feedback)
		web_platform.setup(self, State)
		WebContent.blocking_changed.connect(_on_content_blocking)
		WebContent.start_prefetch()
	for arg in OS.get_cmdline_user_args():
		if not State.developer_tools_available(): break
		if arg.begins_with("--preview="):
			State.begin_preview(1,arg.trim_prefix("--preview="))
		if arg.begins_with("--checkpoint="): State.begin_checkpoint(arg.trim_prefix("--checkpoint="))
		if arg.begins_with("--page="):
			State.open_page(arg.trim_prefix("--page="))
		if arg == "--screenshot": _screenshot_requested = true

func _content_ready() -> bool:
	if flc_entry_mode:return not OS.has_feature("web") or await WebContent.ensure_families(["chapter2","flc_activity"],true)
	if not OS.has_feature("web"): return true
	var owner: Dictionary = State.d
	var ready: bool = await WebContent.ensure_state(owner)
	return ready and is_inside_tree() and is_same(owner, State.d)

func _on_content_blocking(blocking: bool) -> void:
	if blocking:
		# Capture pause ownership before SceneTree notifies its audio players.
		# The same platform pause spans overlapping loading and hidden-tab time.
		if is_instance_valid(web_platform): web_platform.set_content_loading(true)
		_content_owns_tree_pause = not get_tree().paused
		if _content_owns_tree_pause: get_tree().paused = true
	else:
		if _content_owns_tree_pause: get_tree().paused = false
		_content_owns_tree_pause = false
		if is_instance_valid(web_platform): web_platform.set_content_loading(false)

func _box(color: Color, border: Color, radius: int, width: int = 1) -> StyleBoxFlat:
	var box := StyleBoxFlat.new()
	box.bg_color = color
	box.border_color = border
	box.set_border_width_all(width)
	box.set_corner_radius_all(radius)
	box.content_margin_left = 14
	box.content_margin_right = 14
	box.content_margin_top = 10
	box.content_margin_bottom = 10
	return box

func _build_shell() -> void:
	backdrop = ColorRect.new()
	backdrop.color = Color("101e28")
	backdrop.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	backdrop.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(backdrop)
	chapter_label = _label("7:55",NativeUi.FONT_DISPLAY,Color("e9eed7"))
	add_child(chapter_label)
	phone = PanelContainer.new()
	phone.set_meta("phone_ui_scope", true)
	NativeUi.enable_scale_aware_text(phone)
	phone.theme = NativeUi.make_theme(Typography.body_font(),16,16)
	var phone_border := _box(PAPER,Color("0d0c0a"),0,3)
	phone_border.content_margin_left = 3
	phone_border.content_margin_right = 3
	phone_border.content_margin_top = 3
	phone_border.content_margin_bottom = 3
	phone.add_theme_stylebox_override("panel",phone_border)
	phone.size = Vector2(430,860)
	add_child(phone)
	phone_content = VBoxContainer.new()
	phone_content.add_theme_constant_override("separation",0)
	phone.add_child(phone_content)
	phone_padding = Control.new()
	phone_padding.custom_minimum_size = Vector2(424,40)
	phone_padding.mouse_filter = Control.MOUSE_FILTER_IGNORE
	phone_content.add_child(phone_padding)
	var status := HBoxContainer.new()
	status_row = status
	status.custom_minimum_size.y = 40
	phone_content.add_child(status)
	status_label = _label("7:55",14,Color("667b77"))
	status_label.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	status.add_child(status_label)
	phone_mode=_compact_button(State.mode_label(),State.toggle_mode)
	status.add_child(phone_mode)
	status.add_child(_compact_button("设置",_show_settings))
	var header := HBoxContainer.new()
	header_row = header
	phone_content.add_child(header)
	header.add_child(_button("‹",func(): _on_phone_page("phone_home"),Vector2(36,42)))
	title_label = _label("7:55",26)
	title_label.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	header.add_child(title_label)
	quest_label = _label("",14,Color("53704a"))
	quest_label.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	quest_label.custom_minimum_size = Vector2(424,48)
	phone_content.add_child(quest_label)
	phone_scroll = ScrollContainer.new()
	phone_scroll.size_flags_vertical = Control.SIZE_EXPAND_FILL
	phone_scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	# The authored 424px phone canvas owns its app scrollbars. The outer shell
	# still scrolls long fallback pages, but must not reserve another 8px gutter
	# while a header/page transition is settling and widen the phone frame.
	phone_scroll.vertical_scroll_mode = ScrollContainer.SCROLL_MODE_SHOW_NEVER
	phone_content.add_child(phone_scroll)
	page_body = VBoxContainer.new()
	page_body.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	page_body.add_theme_constant_override("separation",0)
	phone_page_margin=MarginContainer.new();phone_page_margin.size_flags_horizontal=Control.SIZE_EXPAND_FILL
	phone_scroll.add_child(phone_page_margin);phone_page_margin.add_child(page_body)
	var footer := HBoxContainer.new()
	footer_row = footer
	phone_content.add_child(footer)
	for item in [{"label":"应用","call":_show_apps},{"label":"物品","call":_show_inventory},{"label":"记录","call":_show_journal}]:
		var btn := _button(item.label,item.call,Vector2(100,44))
		btn.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		footer.add_child(btn)
	if ResourceLoader.exists("res://scripts/ui/phone_chrome.gd"):
		phone_chrome=load("res://scripts/ui/phone_chrome.gd").new()
		phone.add_child(phone_chrome)
		phone_chrome.setup(_read_runtime_state)
		phone_object_pickup=load("res://scripts/ui/phone_object_pickup.gd").new()
		phone_chrome.add_child(phone_object_pickup)
		phone_object_pickup.setup(phone_chrome,func() -> Dictionary: return State.d,_read_runtime_state)
		State.action_completed.connect(phone_object_pickup.accept_action)
		phone_chrome.page_requested.connect(_on_phone_page)
		phone_chrome.task_requested.connect(_show_journal)
		phone_chrome.inspect_requested.connect(_inspect_item)
		phone_chrome.item_selected.connect(func(id: String): State.select_item(id))
		phone_chrome.items_combined.connect(_combine_inventory_items)
		phone_chrome.utility_requested.connect(func(id: String):
			if id=="inventory_toggle":
				State.d.ui.inventoryOpen = not State.d.ui.inventoryOpen
				phone_chrome.refresh(State.d)
		)
	world_frame = PanelContainer.new()
	var world_border := _box(Color("0c151e"),CampusMaterial.WOOD,0,1)
	world_border.content_margin_left=10
	world_border.content_margin_right=10
	world_border.content_margin_top=10
	world_border.content_margin_bottom=10
	world_frame.add_theme_stylebox_override("panel",world_border)
	world_frame.size = Vector2(980,560)
	add_child(world_frame)
	# The frame fits the logical playfield. Its inner surface can use the
	# display's backing pixels without giving the container a larger minimum.
	world_view_slot=Control.new()
	world_view_slot.custom_minimum_size=Vector2(960,540)
	world_view_slot.mouse_filter=Control.MOUSE_FILTER_IGNORE
	world_frame.add_child(world_view_slot)
	if ResourceLoader.exists("res://scripts/world.gd"):
		world = load("res://scripts/world.gd").new()
		world.theme = NativeUi.font_theme(font)
		world.custom_minimum_size = Vector2(960,540)
		world.size = Vector2(960,540)
		world.host_node = self
		world.subtitle_expired.connect(_on_world_notice_expired)
		world_view = load("res://scripts/ui/world_viewport_container.gd").new()
		world_view.world_surface = world
		world_view.custom_minimum_size = Vector2(960,540)
		world_view.stretch = true
		world_view.texture_filter = CanvasItem.TEXTURE_FILTER_NEAREST
		world_view_slot.add_child(world_view)
		world_viewport = SubViewport.new()
		world_viewport.size = Vector2i(960,540)
		world_viewport.canvas_item_default_texture_filter = Viewport.DEFAULT_CANVAS_ITEM_TEXTURE_FILTER_NEAREST
		world_viewport.render_target_update_mode = SubViewport.UPDATE_ALWAYS
		world_view.add_child(world_viewport)
		world_viewport.add_child(world)
		# Main queues State feedback; a standalone world retains its fallback.
		State.feedback.disconnect(world._receive_feedback)
	inventory_dock = PanelContainer.new()
	world_bag_style=NativeUi.box(Color("70503B"),Color("A1744E"),1,5,Vector2(6,6))
	inventory_dock.add_theme_stylebox_override("panel",world_bag_style)
	add_child(inventory_dock)
	var inventory_row := HBoxContainer.new()
	inventory_dock.add_child(inventory_row)
	inventory_scroll = ScrollContainer.new()
	inventory_scroll.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	inventory_scroll.vertical_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	inventory_scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_SHOW_NEVER
	inventory_row.add_child(inventory_scroll)
	inventory_buttons = HBoxContainer.new()
	inventory_buttons.add_theme_constant_override("separation",4)
	inventory_scroll.add_child(inventory_buttons)
	inventory_handle=preload("res://scripts/ui/world_phone_launcher.gd").new()
	inventory_handle.set("glyph","bag")
	inventory_handle.set("loose_object",true)
	inventory_handle.toggle_mode=true
	inventory_handle.pressed.connect(_toggle_world_inventory)
	inventory_handle.name="WorldInventoryHandle"
	inventory_handle.autowrap_mode=TextServer.AUTOWRAP_OFF
	inventory_handle.clip_text=true
	add_child(inventory_handle)
	toast = PhoneNotice.create()
	toast.mouse_filter = Control.MOUSE_FILTER_IGNORE
	toast.z_index = NOTICE_LAYER
	add_child(toast)
	story_caption=StoryCaption.new()
	story_caption.name="ShellStoryCaption"
	story_caption.z_index=NOTICE_LAYER
	add_child(story_caption)
	story_caption.set_process_input(false)
	phone_story_caption=PhoneNotice.create()
	phone_story_caption.name="PhoneStoryCaption"
	phone_story_caption.z_index=story_caption.z_index
	add_child(phone_story_caption)
	voice_player = AudioStreamPlayer.new()
	add_child(voice_player)
	mobile_back = preload("res://scripts/ui/world_phone_launcher.gd").new()
	mobile_back.set("loose_object",true)
	mobile_back.tooltip_text="打开手机"
	mobile_back.accessibility_name=mobile_back.tooltip_text
	mobile_back.pressed.connect(_show_phone_surface)
	mobile_back.name = "WorldPhoneButton"
	add_child(mobile_back)
	phone_world_return = preload("res://scripts/ui/world_phone_launcher.gd").new()
	phone_world_return.set("glyph","map")
	phone_world_return.tooltip_text="返回原地图 · Esc / P"
	phone_world_return.pressed.connect(_return_from_phone)
	phone_world_return.name = "PhoneWorldReturn"
	add_child(phone_world_return)
	world_tasks = preload("res://scripts/ui/world_phone_launcher.gd").new()
	world_tasks.set("glyph","journal")
	world_tasks.tooltip_text="调查记录"
	world_tasks.pressed.connect(_show_world_journal)
	world_tasks.name = "WorldTasks"
	world_tasks.autowrap_mode = TextServer.AUTOWRAP_OFF
	world_tasks.clip_text = true
	world_tasks.text_overrun_behavior = TextServer.OVERRUN_TRIM_ELLIPSIS
	add_child(world_tasks)
	world_mode=preload("res://scripts/ui/world_phone_launcher.gd").new()
	world_mode.name="WorldMode"
	world_mode.pressed.connect(State.toggle_mode)
	add_child(world_mode)
	file_dialog = FileDialog.new()
	file_dialog.theme = NativeFileDialogTheme.create(Typography.body_font())
	file_dialog.access = FileDialog.ACCESS_FILESYSTEM
	file_dialog.filters = PackedStringArray(["*.json ; 7:55 存档"])
	file_dialog.file_selected.connect(_on_file_selected)
	add_child(file_dialog)

func _compact_button(text: String, callback: Callable) -> Button:
	var button := _button(text,callback,Vector2(56,32))
	button.add_theme_font_size_override("font_size",14)
	for state in ["normal","hover","pressed"]:
		var style := _box(Color("e8e6db"),Color("cacdbf"),4)
		style.content_margin_left = 6
		style.content_margin_right = 6
		style.content_margin_top = 4
		style.content_margin_bottom = 4
		button.add_theme_stylebox_override(state,style)
	return button

func _label(text: String, font_size: int = 18, color: Color = INK) -> Label:
	var label := Label.new()
	if font_size >= 24: Typography.apply_display(label)
	else: Typography.apply_body(label)
	label.text = text
	label.add_theme_font_size_override("font_size",font_size)
	label.add_theme_color_override("font_color",color)
	return label

func _button(text: String, call: Callable, minimum: Vector2 = Vector2(0,48)) -> Button:
	var button := Button.new()
	Typography.apply_body(button)
	NativeUi.apply_button(button,CampusMaterial.NAVY,CampusMaterial.PAPER,CampusMaterial.WOOD,2,1,16,Vector2(12,8),CampusMaterial.PAPER)
	button.text = text
	button.custom_minimum_size = minimum
	button.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	if call.is_valid():button.pressed.connect(call)
	return button

func _uses_split_layout() -> bool:
	# Compatibility query for existing scene hosts/tests. No layout owns two
	# interactive surfaces. Compactness must never imply a second world owner.
	return false

func _uses_compact_layout() -> bool:
	return DisplayServer.is_touchscreen_available() or size.x < 1100 or size.x <= size.y

func _has_world_scene() -> bool:
	return not str(State.d.get("native",{}).get("scene","")).is_empty()

func _restore_shell_surface() -> void:
	# Explicit phone/world returns persist this choice at every viewport size.
	# A save without a world still keeps the prologue on its authored phone.
	mobile_world = _has_world_scene() and str(State.d.get("runtimeMode","phone")) == "rpg"

func _surface_navigation_blocked(ignore_world_presentation: bool=false) -> bool:
	if _chapter_three_opening_visible(): return true
	if is_instance_valid(modal) or is_instance_valid(phone_document) or is_instance_valid(active_game) or bool(State.d.ui.controlCenterOpen) or capture_busy: return true
	if State.story_input_locked():
		# A compact reload may already have a paused world dialogue. Its only
		# Return path must remain usable; other story/UI owners stay exclusive.
		var issued: RefCounted = State.get_c3_narrative_session()
		if world_frame.is_visible_in_tree() or issued == null or str(issued.scene) != str(State.d.native.scene): return true
	if is_instance_valid(file_dialog) and file_dialog.visible: return true
	if is_instance_valid(world) and world.capture_mode: return true
	if is_instance_valid(world_effect) and world_effect.get_meta("blocks_input",false): return true
	# An explicit device page may suspend a world-only animation (e.g. the
	# Library shelf). Returning must reveal that same owner so it can finish.
	return not ignore_world_presentation and world_frame.is_visible_in_tree() and (_authored_world_contract() or (is_instance_valid(world) and world._interaction_presentation_blocks()))

func _cancel_surface_gestures(keep_campus_route := false) -> void:
	for button in inventory_buttons.get_children(): button.cancel_gesture()
	if is_instance_valid(phone_chrome) and is_instance_valid(phone_chrome.inventory_slots):
		for button in phone_chrome.inventory_slots.get_children(): button.cancel_gesture()
	if is_instance_valid(world):
		world.cancel_exploration_gestures(keep_campus_route)
		world.walk_clock = 0
	if is_instance_valid(world_viewport): world_viewport.gui_release_focus()
	get_viewport().gui_release_focus()

func _show_phone_surface() -> void:
	_cancel_library_reveal()
	if _surface_navigation_blocked(): return
	_cancel_surface_gestures()
	world_page_origin_scene = ""
	mobile_world = false
	# Keep the existing world-to-phone homepage route and its app lifecycle.
	State.show_phone_home()
	_layout()
	phone_world_return.grab_focus()

func _library_reading_locked()->bool:
	# A hidden retained phone page must not own input while a world reveal runs.
	if not phone.is_visible_in_tree():return false
	if str(State.d.native.page)!="library_rule" or not State.d.ui.libraryFinalsPuzzle.archivedRuleCollected or State.d.ui.libraryFinalsPuzzle.archivedRuleRead:return false
	var reader:Node=page_body.find_child("LibraryRuleReader",true,false) if is_instance_valid(page_body) else null
	return reader!=null and not bool(reader.get_meta("end_seen",false))

func _return_from_phone() -> void:
	if _library_reading_locked():return
	if not _has_world_scene() or _surface_navigation_blocked(): return
	State.resume_world_surface()
	_show_world_mobile()

func _back_from_phone() -> void:
	if _library_reading_locked():return
	# Escape follows the same visible navigation callbacks as pointer/touch.
	# Only the phone homepage hands control back to the world.
	if is_instance_valid(phone_document):
		_close_phone_document()
		return
	if State.d.ui.controlCenterOpen:
		_on_phone_action("native_control_center_close",null)
		return
	if is_instance_valid(active_game): return
	if str(State.d.native.page)=="phone_home":
		_return_from_phone()
		return
	if phone_builder!=null and phone_builder.back_navigation(page_body): return
	if header_row.visible: _on_phone_page("phone_home")

func _focus_world_surface() -> void:
	if not is_instance_valid(world) or not world_frame.is_visible_in_tree(): return
	if _surface_navigation_blocked(true): return
	world.grab_focus()

func _on_controller_page_intent(_action: String,_previous: Dictionary,current: Dictionary,result: Dictionary) -> void:
	if _action == "c1_scatter_complete" and not _previous.flags.codeScattered and current.flags.codeScattered and is_instance_valid(phone_chrome):
		var burst := page_body.find_child("FriendAttackBurst", true, false) as PanelContainer
		if burst != null:
			phone_chrome.reveal_first_task(burst, current)
	elif _action == "c1_friend_cancel" and is_instance_valid(phone_chrome):
		phone_chrome.finish_task_intro()
	# The source recovery action explicitly opens the restored world inventory.
	if _action=="c2_recover_card" and not _previous.actOne.inventoryRecovered and current.actOne.inventoryRecovered:
		compact_inventory_open=true
		_refresh_inventory_dock()
		_layout()
	if _action=="lib_shelf" and _begin_library_reveal(_previous,current,result): return
	if result.get("page","") == "library_rule" and current.native.scene=="library_interior":
		_open_library_world_document.call_deferred("library_rule");return
	if result.has("open_c4_floor_selection"):
		_open_chapter4_floor_selection(result.open_c4_floor_selection)
		return
	if _action=="c35_replay" and _recovered_replay_eligible():
		# The original runtime gate mounts the recovered film from this accepted
		# transition, without a second generic "play" page in between.
		_resume_recovered_replay.call_deferred()
	if _action=="c4_prologue_end" and not bool(_previous.get("chapter4",{}).get("prologueSeen",false)) and bool(current.get("chapter4",{}).get("prologueSeen",false)) and result.get("world_effect",{}).get("kind","")=="paper_flight":
		# This controller commits its world internally and returns a world effect.
		# Reveal that same world before the effect's first rendered frame.
		_show_world_mobile()
		return
	if _action=="lib_story_complete" and not str(result.get("story_finished","")).is_empty(): _focus_library_story.call_deferred()
	if _action in ["c4_checkin_card","c4_checkin_paper"] and current.get("chapter4",{}).get("phase","")=="exterior_closure" and _previous.get("chapter4",{}).get("phase","")=="morning_checkin":
		# Source check-in hands off automatically through the actual door reveal.
		_show_world_mobile()
		_resume_chapter4_closure.call_deferred()
		return
	# Only a genuine controller-opened device intent creates a fresh session.
	if _action=="c4_power" and result.get("page","")=="c4_device":
		if _open_chapter4_power(current):return
	if _action in ["c4_clock","c4_clock_inspected"] and result.get("page","")=="c4_device":
		if _open_chapter4_clock(current):return
	if _action.begins_with("c4_device_") and result.get("page","")=="c4_device":
		if _open_chapter4_device(_action.trim_prefix("c4_device_"),current): return
	if result.has("open_canteen_device"):
		_open_c3_device(str(result.open_canteen_device))
		return
	if result.get("open_canteen_mixer",false):
		_open_c3_device("mixer")
		return
	if result.has("open_theater_device"):
		var fresh_chest_scan: bool=str(result.open_theater_device)=="chest" and not bool(_previous.theaterHunt.propBoxOpened) and bool(current.theaterHunt.propBoxOpened)
		_open_c3_device(str(result.open_theater_device),fresh_chest_scan)
		return
	if result.get("open_inventory",false):
		State.d.ui.inventoryOpen=true
		if is_instance_valid(phone_chrome): phone_chrome.refresh(State.d)
	if result.get("open_world",false) and not str(current.get("native",{}).get("scene","")).is_empty():
		_show_world_mobile()
		return
	if _action=="lib_enter" and result.get("scene","")=="library_interior" and current.get("native",{}).get("scene","")=="library_interior":
		# The Library app's explicit return uses the controller's existing scene
		# result. Reveal that retained world only after entry actually succeeds.
		_show_world_mobile()
		_focus_library_story.call_deferred()
		return
	# A world device can intentionally open an existing phone/page surface. In
	# compact layout that surface must become visible; an ordinary refresh is
	# never navigation. No controller fact or world position is changed here.
	var scene: String=str(current.get("native",{}).get("scene",""))
	if result.get("narrative_owned",false):
		# Phone inventory puzzles can issue world dialogue without first opening
		# a world device. Verify the real controller session, not a result flag or
		# stale page marker, before revealing its retained scene and single host.
		var issued: RefCounted = State.get_c3_narrative_session()
		if issued != null and not scene.is_empty() and str(issued.scene) == scene:
			_show_world_mobile()
			return
	if not result.has("page"): return
	var page: String=str(result.page)
	if page.is_empty(): return
	# Scene-entry pages remain world entries. A controller's explicit home or
	# phone-mode handoff (including the rain return) is a real phone destination.
	if result.has("scene") and not str(result.scene).is_empty() and page!="phone_home" and current.get("runtimeMode","")!="phone":
		if scene != str(_previous.get("native",{}).get("scene","")): _show_world_mobile()
		return
	if result.has("game") or result.has("world_effect") or result.has("narrative"): return
	if mobile_world:
		world_page_origin_scene=scene if not scene.is_empty() and page!="phone_home" else ""
		_cancel_surface_gestures()
		mobile_world=false
		_layout()
	elif page=="phone_home" or scene!=world_page_origin_scene:
		world_page_origin_scene=""

func _begin_library_reveal(previous: Dictionary,current: Dictionary,result: Dictionary) -> bool:
	# State has already accepted and saved this exact acquisition. Only defer
	# its visible page handoff; the original controller remains the sole owner.
	if result.get("page","")!="library_rule" or str(current.get("native",{}).get("scene",""))!="library_interior": return false
	var before: Dictionary=previous.get("ui",{}).get("libraryFinalsPuzzle",{})
	var after: Dictionary=current.get("ui",{}).get("libraryFinalsPuzzle",{})
	if before.get("archivedRuleCollected",false) or not after.get("archivedRuleCollected",false): return false
	if not previous.get("items",{}).get("callNumber755",false) or current.get("items",{}).get("callNumber755",false) or not current.get("items",{}).get("archivedLeaveRule",false): return false
	if not is_instance_valid(world) or world.scene_id!="library_interior" or world.library_layers==null: return false
	var layer: RefCounted=world.library_layers
	layer.sync(State.d)
	if not layer.shelf_animating or not layer.owns_shelf_reveal(State.d,layer.reveal_serial): return false
	pending_library_reveal={"owner":State.d,"layer":layer,"serial":layer.reveal_serial}
	_show_world_mobile()
	return true

func _library_reveal_current() -> bool:
	if pending_library_reveal.is_empty() or not is_same(State.d,pending_library_reveal.owner): return false
	if not is_instance_valid(world) or world.library_layers!=pending_library_reveal.layer or world.scene_id!="library_interior": return false
	if not mobile_world or not world_frame.is_visible_in_tree() or str(State.d.native.page)!="library_rule": return false
	if not State.d.items.get("archivedLeaveRule",false) or State.d.ui.libraryFinalsPuzzle.get("archivedRuleRead",false): return false
	if is_instance_valid(modal) or is_instance_valid(phone_document) or is_instance_valid(active_game) or State.story_input_locked() or bool(State.d.ui.controlCenterOpen): return false
	return pending_library_reveal.layer.owns_shelf_reveal(State.d,int(pending_library_reveal.serial))

func _cancel_library_reveal() -> void:
	if pending_library_reveal.is_empty(): return
	var pending: Dictionary=pending_library_reveal
	pending_library_reveal={}
	pending.layer.cancel_shelf_reveal(pending.owner,int(pending.serial))
	if is_instance_valid(world): world.queue_redraw()

func _validate_library_reveal() -> void:
	if not pending_library_reveal.is_empty() and not _library_reveal_current(): _cancel_library_reveal()

func _open_library_world_document(page:String)->void:
	if State.d.native.page!=page or State.d.native.scene!="library_interior" or not pending_library_reveal.is_empty():return
	if is_instance_valid(modal):return
	if world.library_layers!=null and world.library_layers.shelf_animating:return
	_show_world_mobile()
	phone_builder.s=State.d
	modal=preload("res://scripts/ui/library_world_document.gd").new()
	modal.configure(self,phone_builder,page,State.get_view(page))
	add_child(modal);_layout_modal()
	phone_chrome.set_input_blocked(true)

func _library_world_presentation(cue: String,payload: Dictionary,layer: RefCounted) -> void:
	if cue!="library_archived_rule_reveal_completed":
		_game_presentation(cue,payload)
		return
	_validate_library_reveal()
	if pending_library_reveal.is_empty() or layer!=pending_library_reveal.layer: return
	if payload.get("itemId","")!="archivedLeaveRule" or int(payload.get("revealSerial",-1))!=int(pending_library_reveal.serial): return
	if layer.shelf_animating or layer.shelf_phase!="complete": return
	# Retire first so duplicate or delayed cues cannot reopen the page. The
	# earned reader already exists; this does not dispatch lib_read_rule.
	pending_library_reveal={}
	_game_presentation(cue,payload)
	world_page_origin_scene="library_interior"
	_open_library_world_document("library_rule")

func _chapter_three_opening_visible() -> bool:
	return is_instance_valid(c3_scene_host) and is_instance_valid(c3_scene_host.opening) and c3_scene_host.opening.is_visible_in_tree()

func mobile_surface_prefers_landscape() -> bool:
	if is_instance_valid(active_game): return game_viewport.x > game_viewport.y
	return flc_entry_mode or _chapter_three_opening_visible() or (mobile_world and _has_world_scene())

func _layout_mobile_surface() -> void:
	if not mobile_surface_managed: return
	var viewport := get_viewport()
	var extent := viewport.get_visible_rect().size
	var landscape := mobile_surface_prefers_landscape()
	var turn := 0
	if landscape and extent.x < extent.y: turn = 1
	elif not landscape and extent.x > extent.y: turn = -1
	if turn != mobile_surface_rotation:
		if is_instance_valid(world): _cancel_surface_gestures(true)
		mobile_surface_rotation = turn
	var transform := Transform2D.IDENTITY
	if turn == 1: transform = Transform2D(Vector2.DOWN, Vector2.LEFT, Vector2(extent.x, 0))
	elif turn == -1: transform = Transform2D(Vector2.UP, Vector2.RIGHT, Vector2(0, extent.y))
	viewport.global_canvas_transform = transform
	size = Vector2(extent.y, extent.x) if turn != 0 else extent

func _exit_tree() -> void:
	if mobile_surface_managed and is_instance_valid(get_viewport()):
		get_viewport().global_canvas_transform = Transform2D.IDENTITY

func _layout() -> void:
	_layout_mobile_surface()
	if flc_entry_mode:
		if is_instance_valid(active_game):active_game.configure_activity_layout(size,size.x<760)
		return
	if _room302_studio_active():
		_layout_modal()
		return
	var available := size
	var compact_layout := _uses_compact_layout()
	var fitted_activity: bool = _activity_owns_scene()
	var opening := _chapter_three_opening_visible()
	var has_world := _has_world_scene()
	if not has_world: mobile_world = false
	var safe_insets := _world_safe_insets() if compact_layout else Vector4.ZERO
	if mobile_surface_rotation == 1: safe_insets = Vector4(safe_insets.y, safe_insets.z, safe_insets.w, safe_insets.x)
	elif mobile_surface_rotation == -1: safe_insets = Vector4(safe_insets.w, safe_insets.x, safe_insets.y, safe_insets.z)
	var phone_insets := safe_insets if DisplayServer.is_touchscreen_available() else Vector4.ZERO
	var phone_top := 18.0 + phone_insets.y
	var phone_width := available.x - phone_insets.x - phone_insets.z
	var phone_space := Vector2(phone_width - 24, available.y - phone_top - phone_insets.w - (64 if has_world else 18))
	# WebDisplay expresses this viewport in CSS-sized logical pixels. Let large
	# browser windows use the available height instead of stopping at 430x860;
	# the authored phone and every anchored hit area still scale together.
	var fit_scale := maxf(.1,minf(phone_space.y / 860.0,phone_space.x / 430.0))
	var phone_scale := fit_scale
	phone.scale = Vector2.ONE * phone_scale
	phone.size = Vector2(430,860)
	phone.position = Vector2(phone_insets.x+(phone_width-430*phone_scale)/2,phone_top+(phone_space.y-860*phone_scale)/2)
	phone.visible = not mobile_world and not fitted_activity and not opening
	# Return, resize and activity cancellation may reveal a retained dirty page
	# without another State.changed signal. Coalesce one current-state rebuild.
	if phone.visible and phone_page_dirty: _schedule_refresh()
	var mode_unlocked:=State.mode_switch_unlocked()
	phone_mode.visible=mode_unlocked
	phone_mode.text=State.mode_label()
	# One measured reading gutter below reserves the painted bag + badge.
	# Keep the upstream page wrapper, without stacking a second approximate inset.
	phone_world_return.visible = phone.visible and has_world and not is_instance_valid(active_game)
	var return_scale:=maxf(1,phone_scale)
	phone_world_return.scale=Vector2.ONE*return_scale
	phone_world_return.position = available-Vector2(56,56)*return_scale-Vector2(phone_insets.z,phone_insets.w)
	phone_world_return.size = Vector2(44,44)
	if not phone.visible: photo_brightness_session.reset()
	elif not photo_brightness_session.mounted and str(State.d.native.page)=="photos":
		photo_brightness_session.observe("photos",State.d.ui)
	world_frame.visible = mobile_world and not fitted_activity and not opening
	world_viewport.gui_disable_input = not world_frame.visible
	mobile_back.visible=world_frame.visible and not is_instance_valid(active_game)
	var authored_world := _authored_world_contract()
	var compact:bool=mobile_world and compact_layout and not authored_world
	compact_world_contract=compact
	var world_extent:=Vector2(960,540)
	var border:StyleBoxFlat=world_frame.get_theme_stylebox("panel")
	var margin:=2.0 if compact else 10.0
	border.content_margin_left=margin; border.content_margin_right=margin
	border.content_margin_top=margin; border.content_margin_bottom=margin
	var safe_extent:=available-Vector2(safe_insets.x+safe_insets.z+4,safe_insets.y+safe_insets.w+4)
	if compact:
		var insets:=safe_insets
		var frame_extent:=world_extent+Vector2.ONE*4
		var world_scale:=maxf(.01,minf(safe_extent.x/frame_extent.x,safe_extent.y/frame_extent.y))
		# The mobile surface is already oriented. Keep the source canvas 16:9
		# inside the usable bounds and reserve readable root-space controls.
		world_frame.scale=Vector2.ONE*world_scale
		world_frame.position=Vector2(insets.x+2,insets.y+2)+(safe_extent-frame_extent*world_scale)/2
		world_frame.size=frame_extent
	else:
		world_frame.size=Vector2(980,560)
		var world_scale:=minf((available.x-4)/980.0,(available.y-4)/560.0)
		world_frame.scale=Vector2.ONE*world_scale
		world_frame.position=(available-Vector2(980,560)*world_scale)/2
	# The world rectangle never depends on inventory contents or a bag-open flag.
	var play_rect:=Rect2(world_frame.position+Vector2.ONE*margin*world_frame.scale,world_extent*world_frame.scale)
	if world_frame.visible:
		_configure_world_surface(world_extent,margin,compact)
		play_rect=get_global_transform().affine_inverse()*world_view.get_global_rect()
	_layout_world_bag(play_rect,mode_unlocked)
	if is_instance_valid(battery_prank):
		battery_prank.position=phone.position if phone.visible else world_frame.position
		battery_prank.scale=phone.scale if phone.visible else world_frame.scale
		battery_prank.size=Vector2(430,860) if phone.visible else Vector2(960,540)
		battery_prank.move_to_front()
	chapter_label.visible=false
	_layout_toast()
	if is_instance_valid(phone_chrome):
		phone_chrome.set_display_covered(is_instance_valid(active_game))
		phone_chrome.set_input_blocked(is_instance_valid(modal) or is_instance_valid(active_game) or is_instance_valid(phone_document))
	if active_game:
		if fitted_activity:
			if active_game.has_method("configure_ride_safe_area"): active_game.configure_ride_safe_area(safe_insets)
			active_game.configure_activity_layout(available,compact_layout)
		else:
			var game_scale := minf((available.x-20)/game_viewport.x,(available.y-20)/game_viewport.y)
			active_game.scale=Vector2.ONE*game_scale
			active_game.position=(available-game_viewport*game_scale)/2
	_layout_modal()
	if is_instance_valid(file_dialog) and file_dialog.visible: NativeFileDialogTheme.fit(file_dialog,size)
	_sync_selected_world_overlay()
	_layout_phone_reading_gutters()
	if world_frame.visible and not authored_world: world.fit_library_camera(safe_extent)

func _layout_world_bag(play_rect:Rect2,mode_unlocked:bool) -> void:
	var scene:=str(State.d.native.scene) if mobile_world else ""
	if scene!=world_bag_scene: compact_inventory_open=false
	world_bag_scene=scene
	var opened:=mobile_back.visible and compact_inventory_open
	inventory_handle.visible=mobile_back.visible
	inventory_handle.set_pressed_no_signal(compact_inventory_open)
	inventory_handle.tooltip_text="收起随身书包" if compact_inventory_open else "打开随身书包"
	inventory_handle.accessibility_name=inventory_handle.tooltip_text
	inventory_handle.focus_next=inventory_handle.get_path_to(world_tasks) if opened else NodePath()
	world_tasks.visible=opened
	world_mode.visible=opened and mode_unlocked
	inventory_dock.visible=opened
	var items_available:=_inventory_dock_available()
	inventory_scroll.visible=items_available
	# Keep the established touch target on small displays and let desktop
	# chrome grow with the same game surface as the text above it.
	var chrome_scale:=maxf(1,WorldOverlay.ui_scale(play_rect.size))
	for control: Control in [mobile_back,world_tasks,world_mode,inventory_handle,inventory_dock]:
		control.scale=Vector2.ONE*chrome_scale
	mobile_back.position=play_rect.end-Vector2.ONE*(44*chrome_scale+8)
	mobile_back.size=Vector2(44,44)
	inventory_handle.position=mobile_back.position-Vector2(52,8)*chrome_scale
	inventory_handle.size=Vector2(52,52)
	var controls_width:=102.0 if mode_unlocked else 54.0
	world_bag_style.content_margin_left=controls_width
	var pocket_right:=inventory_handle.position.x-5*chrome_scale
	var slot_width:=float(48*inventory_buttons.get_child_count()-4) if items_available else 0.0
	var pocket_width:=minf(controls_width+6+slot_width,(pocket_right-play_rect.position.x-8)/chrome_scale)
	inventory_dock.position=Vector2(pocket_right-pocket_width*chrome_scale,mobile_back.position.y-6*chrome_scale)
	inventory_dock.size=Vector2(pocket_width,56)
	# World framing uses this established y anchor for the lower safe edge.
	world_tasks.position=inventory_dock.position+Vector2(6,6)*chrome_scale
	world_tasks.size=Vector2(44,44)
	world_mode.position=inventory_dock.position+Vector2(54,6)*chrome_scale
	world_mode.size=Vector2(44,44)
	world_mode.set("glyph","dark" if State.d.native.mode=="dark" else "light")
	world_mode.tooltip_text=State.mode_label()
	world_mode.accessibility_name=world_mode.tooltip_text
	world_mode.queue_redraw()
	var dock_rect:=inventory_dock.get_global_rect()
	if dock_rect!=inventory_dock_rect:
		for button in inventory_buttons.get_children(): button.cancel_gesture()
		inventory_dock_rect=dock_rect
	_sync_inventory_dock_input()

func _layout_phone_reading_gutters() -> void:
	if not is_instance_valid(page_body) or not is_instance_valid(phone_chrome):return
	if str(State.d.native.page)=="zjuding" and phone_builder!=null:
		phone_chrome._layout_inventory_anchor()
		phone_builder.lake_apps.layout_map_header(page_body,phone_chrome)
	var margin: MarginContainer=page_body.get_node_or_null("FallbackReadingMargin")
	if margin==null:return
	phone_chrome._layout_inventory_anchor()
	var inset:=12
	if not phone_chrome.inventory_open and phone_chrome.inventory_handle.is_visible_in_tree() and phone_chrome._reading_inventory_anchor():
		var handle: Rect2=phone_chrome.inventory_handle.get_global_rect()
		var paint: StyleBox=phone_chrome.inventory_handle.get_theme_stylebox("normal")
		var paint_scale:float=absf(phone_chrome.inventory_handle.get_global_transform_with_canvas().get_scale().x)
		var shadow:=handle.grow(paint.shadow_size*paint_scale)
		shadow.position+=paint.shadow_offset*paint_scale
		handle=handle.merge(shadow).merge(phone_chrome.inventory_count.get_global_rect())
		var column: Rect2=margin.get_global_rect()
		var content_scale:=maxf(.001,absf(margin.get_global_transform_with_canvas().get_scale().x))
		# Reserve the full column because the handle remains vertically draggable.
		if handle.end.x>column.position.x:
			inset=maxi(inset,ceili((handle.end.x-column.position.x)/content_scale)+8)
	margin.add_theme_constant_override("margin_left",inset)

func _activity_owns_scene() -> bool:
	# Layout adapters opt into one full-scene owner. The shared host opts in
	# for chase and source fishing; other activities retain their own contracts.
	return is_instance_valid(active_game) and active_game.has_method("configure_activity_layout") and (not active_game.has_method("uses_activity_layout") or active_game.uses_activity_layout())

func _authored_world_contract() -> bool:
	# Active cinematics retain their source camera/aspect through interruptions.
	# A canteen session waiting for proximity still belongs to exploration.
	return is_instance_valid(active_game) or (is_instance_valid(world_effect) and not (world_effect.has_method("uses_responsive_exploration") and world_effect.uses_responsive_exploration())) or (is_instance_valid(c3_scene_host) and c3_scene_host.owns_world_contract()) or (is_instance_valid(c3_narrative_host) and c3_narrative_host.owns_world_contract()) or (is_instance_valid(library_story_host) and library_story_host.current!=null)

func _configure_world_surface(extent: Vector2,margin: float,compact: bool) -> void:
	if not is_instance_valid(world): return
	world_view_slot.position=Vector2.ONE*margin
	world_view_slot.size=extent
	var to_pixels:=get_viewport().get_final_transform()*world_view_slot.get_global_transform_with_canvas()
	var density:=to_pixels.get_scale().x
	if is_zero_approx(density): return
	# Fit whole physical pixels at exactly 16:9 so every world renders 1:1
	# while the camera and input stay in the authored logical extent.
	var units:=maxi(1,floori(extent.x*density/16.0))
	var dimensions:=Vector2i(16,9)*units
	var view_scale:=Vector2.ONE/density
	# Center in the authored axes before snapping the oriented origin to pixels.
	var origin_pixels:=(to_pixels*((extent-Vector2(dimensions)*view_scale)/2.0)).round()
	var view_position:=to_pixels.affine_inverse()*origin_pixels
	var context: Array=[extent,compact,world_frame.get_global_transform_with_canvas()]
	var layout_changed: bool=context!=world_surface_context
	var backing_changed: bool=world_viewport.size!=dimensions or not world_view.position.is_equal_approx(view_position) or not world_view.scale.is_equal_approx(view_scale)
	world_surface_context=context
	world_view.position=view_position
	world_view.scale=view_scale
	world_view.custom_minimum_size=Vector2(dimensions)
	world_view.size=Vector2(dimensions)
	world.custom_minimum_size=extent
	world.size=extent
	world.scale=Vector2.ONE*(float(dimensions.x)/extent.x)
	world.mobile_exploration=compact
	world_frame.size=extent+Vector2.ONE*margin*2.0
	if layout_changed or backing_changed:
		# A pointer captured against the old projection cannot survive a reflow.
		for button in inventory_buttons.get_children(): button.cancel_gesture()
		world.cancel_exploration_gestures(true)
		if layout_changed: world.pan_offset=Vector2.ZERO
		world._update_camera()
		world.queue_redraw()

func _notice_scene_busy() -> bool:
	# Generic modal results retain their reserved row. Devices with a local
	# feedback owner are filtered before anything reaches this queue.
	if is_instance_valid(c3_device_panel): return true
	if is_instance_valid(modal_notice_slot): return false
	# Local phone receipts own the phone's notice lane temporarily.
	# Hidden transient notices still age and expire.
	if is_instance_valid(phone) and phone.visible:
		var local_notice:=page_body.find_child("SourceToast",true,false) if is_instance_valid(page_body) else null
		if is_instance_valid(local_notice) and local_notice.is_visible_in_tree(): return true
		if is_instance_valid(battery_prank) and battery_prank.visible: return true
	if is_instance_valid(active_game) or is_instance_valid(phone_document) or is_instance_valid(control_center): return true
	if is_instance_valid(file_dialog) and file_dialog.visible: return true
	if State.story_input_locked() or str(State.d.native.page)=="desktop":return true
	if is_instance_valid(world_effect) and world_effect.get_meta("blocks_input",false): return true
	if is_instance_valid(library_story_host) and library_story_host.current!=null: return true
	if is_instance_valid(c3_scene_host) and c3_scene_host.owns_world_contract(): return true
	return is_instance_valid(c3_narrative_host) and is_instance_valid(c3_narrative_host.view) and c3_narrative_host.view.is_visible_in_tree()

func _world_notice_owned() -> bool:
	return notice_surface=="world" and is_instance_valid(world) and world.subtitle_revision==notice_world_revision and world.subtitle==notice_queue.current.get("text","")

func _on_world_notice_expired(revision:int,text:String) -> void:
	# Only the surface that actually read this queue item can finish its clock.
	# A replacement hint/scene may share its text, but not its revision.
	if notice_surface=="world" and revision==notice_world_revision and text==notice_queue.current.get("text",""):
		notice_queue.sync_remaining(0)

func _sync_notice_remaining() -> void:
	if _world_notice_owned():notice_queue.sync_remaining(world.subtitle_left)

func _hide_notice_surface() -> void:
	if _world_notice_owned():
		world.subtitle=""; world.subtitle_left=0; world.queue_redraw()
	notice_surface="";notice_world_revision=-1
	toast.text="";toast_time=0;toast.hide()
	if is_instance_valid(modal_notice_slot):modal_notice_slot.hide()
	_sync_home_notice_lane()

func _sync_home_notice_lane() -> void:
	# The persistent home banner is an entry point, not a second toast. Keep
	# its route intact while a transient phone notice owns the same top lane.
	if not is_instance_valid(page_body): return
	var local_notice:=page_body.find_child("SourceToast",true,false)
	var occupied: bool=is_instance_valid(phone) and phone.visible and not is_instance_valid(modal_notice_slot) and (
		(is_instance_valid(toast) and toast.visible and notice_surface=="toast")
		or (is_instance_valid(local_notice) and local_notice.is_visible_in_tree())
		or (is_instance_valid(battery_prank) and battery_prank.visible))
	for banner_name: String in ["HomeFriendNotice","HomeInterludeTopNotice"]:
		var banner:=page_body.find_child(banner_name,true,false) as Control
		if is_instance_valid(banner) and banner.get_meta("phone_notice_lane","")=="home_banner": banner.visible=not occupied

func _on_local_phone_notice_shown() -> void:
	# A local receipt is newer ordinary feedback, not a reason to save an old
	# Main toast for later. Critical captions and persistent records are separate.
	_hide_notice_surface();notice_queue.clear();_layout_toast()

func _modal_notice_width() -> float:
	var limit:=maxf(1,modal_panel.size.x-32)
	# The container rounds its allocated width after a fractional resize.
	return minf(limit,modal_notice_slot.size.x) if modal_notice_slot.size.x>0 else limit

func _layout_story_caption() -> void:
	if not is_instance_valid(story_caption):return
	var on_surface:=_story_caption_on_surface()
	var phone_caption_visible: bool = on_surface and not story_caption_line.text.is_empty() and is_instance_valid(phone) and phone.visible and not is_instance_valid(active_game) and not is_instance_valid(modal_notice_slot) and not _feedback_world_active()
	phone_story_caption.visible=phone_caption_visible
	if not on_surface:
		if story_caption_surface=="world" and is_instance_valid(world) and world.subtitle==story_caption_line.text:
			world.subtitle="";world.subtitle_left=0;world.queue_redraw()
		story_caption_surface="";story_caption.session=null;story_caption.tick();return
	# The rehearsal owns its stage-mounted prompter and performance subtitles.
	# A still-live world line must not fall back to a second window-space card.
	if is_instance_valid(active_game) and active_game.get_script()!=null and active_game.get_script().resource_path=="res://scripts/games/theater_shadow_rehearsal.gd":
		if story_caption_surface=="world" and is_instance_valid(world) and world.subtitle==story_caption_line.text:
			world.subtitle="";world.subtitle_left=0;world.queue_redraw()
		story_caption_surface="";story_caption.session=null;story_caption.tick();return
	if _feedback_world_active() and not is_instance_valid(modal_notice_slot):
		story_caption.session=null;story_caption.tick()
		world._receive_feedback(story_caption_line.text);world.subtitle_left=story_caption_time;world.queue_redraw()
		story_caption_surface="world";return
	if story_caption_surface=="world" and is_instance_valid(world) and world.subtitle==story_caption_line.text:
		world.subtitle="";world.subtitle_left=0;world.queue_redraw()
	story_caption_surface="caption"
	if phone_caption_visible:
		story_caption.session=null;story_caption.tick()
		phone_story_caption.scale=phone.scale
		PhoneNotice.layout(phone_story_caption,392)
		phone_story_caption.position=phone.position+Vector2(19,820-phone_story_caption.size.y)*phone.scale
		return
	story_caption.session=story_caption_line
	story_caption.text_scale=float(State.d.native.settings.get("text_scale",1.0))
	if is_instance_valid(modal_notice_slot):
		var unit:float=modal_panel.scale.x
		var available:=maxf(1,modal_panel.size.y-100)
		story_caption.screen_rect=Rect2(modal_notice_slot.global_position,Vector2(_modal_notice_width(),available)*unit)
		story_caption.tick();story_caption.panel.position.y=modal_notice_slot.global_position.y
		modal_notice_slot.custom_minimum_size.y=story_caption.panel.size.y/unit;modal_notice_slot.show()
	elif is_instance_valid(phone) and phone.visible:
		story_caption.screen_rect=Rect2(phone.position+Vector2(19,100)*phone.scale,Vector2(392,720)*phone.scale)
		story_caption.tick()
		story_caption.panel.position.y=story_caption.screen_rect.end.y-story_caption.panel.size.y
	else:
		story_caption.screen_rect=Rect2(16,64,maxf(1,size.x-32),maxf(1,size.y-144))
		story_caption.tick()
		story_caption.panel.position.y=story_caption.screen_rect.end.y-story_caption.panel.size.y

func _layout_toast() -> void:
	if not is_instance_valid(toast): return
	var layer: int=modal.z_index+1 if is_instance_valid(modal_notice_slot) and is_instance_valid(modal) else NOTICE_LAYER
	toast.z_index=layer;story_caption.z_index=layer
	_retire_local_feedback_on_takeover()
	_sync_notice_remaining()
	if _notice_scene_busy() or _story_caption_on_surface():
		_hide_notice_surface();_layout_story_caption();return
	_layout_story_caption()
	if notice_queue.current.is_empty():
		_hide_notice_surface();return
	var item:Dictionary=notice_queue.current
	if item.origin!=_notice_origin():
		_hide_notice_surface();return
	var use_world:=_feedback_world_active() and not is_instance_valid(modal_notice_slot)
	if use_world:
		# A local world hint is another live owner, not stale space to overwrite.
		if not world.subtitle.is_empty() and world.subtitle_left>0 and not _world_notice_owned():
			_hide_notice_surface();return
		toast.text="";toast_time=0;toast.hide()
		_sync_home_notice_lane()
		if not _world_notice_owned():
			world._receive_feedback(item.text)
			notice_world_revision=world.subtitle_revision
			if not item.get("exact",false) and float(item.elapsed)==0:
				# The lake's source catch failure has a special three-second lifetime.
				# Set the initial duration, not fictitious already-read time.
				item.duration=minf(float(item.duration),world.subtitle_left)
				item.remaining=minf(float(item.remaining),float(item.duration))
		world.subtitle_left=float(item.remaining);world.queue_redraw();notice_surface="world";return
	if notice_surface=="world":_hide_notice_surface()
	notice_surface="toast"
	PhoneNotice.set_message(toast,item.text,item.speaker)
	toast_time=float(item.remaining)
	if is_instance_valid(modal_notice_slot):
		modal_notice_slot.show();toast.scale=modal_panel.scale
		PhoneNotice.layout(toast,_modal_notice_width())
		modal_notice_slot.custom_minimum_size.y=toast.size.y;toast.global_position=modal_notice_slot.global_position
	elif is_instance_valid(phone) and phone.visible:
		toast.scale=phone.scale;PhoneNotice.layout(toast,392)
		toast.position=phone.position+Vector2(19,55)*phone.scale
	else:
		var unit:=WorldOverlay.ui_scale(size)
		toast.scale=Vector2.ONE*unit
		PhoneNotice.layout(toast,minf(680,maxf(160,size.x/unit-32)))
		toast.position=Vector2((size.x-toast.size.x*unit)/2,maxf(12*unit,size.y-toast.size.y*unit-maxf(72*unit,size.y*.1)))
	toast.move_to_front()
	_sync_home_notice_lane()

func _advance_notices(delta:float) -> void:
	var world_clock_owned:=_world_notice_owned()
	_sync_notice_remaining()
	story_caption_time=maxf(0,story_caption_time-maxf(0,delta))
	if not notice_queue.current.is_empty():
		if float(notice_queue.current.remaining)<=0:
			_hide_notice_surface();notice_queue.finish()
		# A visible world notice has already advanced on the world's clock.
		# Every other transient ages even under dialogue, battery warnings or
		# hidden controls, rather than replaying stale interaction results later.
		elif not world_clock_owned:notice_queue.advance(delta)
	_layout_toast()

func _show_story_caption(text:String,tone:String,duration:float,speaker:String="") -> void:
	_sync_notice_remaining();_hide_notice_surface();notice_queue.discard(text)
	story_caption_origin=_notice_origin()
	story_caption_line.text=text
	story_caption_line.speaker=speaker if not speaker.is_empty() else str(PhoneNotice.SPEAKERS.get(tone,"系统"))
	PhoneNotice.set_message(phone_story_caption,story_caption_line.text,story_caption_line.speaker)
	story_caption_time=maxf(.1,duration)
	_layout_toast()

func _clear_notice_presentations() -> void:
	_hide_notice_surface();notice_queue.clear()
	story_caption_time=0;_layout_story_caption()

func _scene_owns_feedback(message: String) -> bool:
	if str(State.d.native.page)!="desktop": return false
	var line:=message.strip_edges().trim_suffix("。")
	return line=="还睡？！早八要迟到了！！" if State.d.native.get("wake_warned",false) else line=="早八快上课了。不得不说，你还敢赖床，心理素质真硬"

func _schedule_layout() -> void:
	if relayout_pending: return
	relayout_pending = true
	_relayout_after_minimum.call_deferred()

func _relayout_after_minimum() -> void:
	relayout_pending = false
	if is_inside_tree(): _layout()

func _layout_modal() -> void:
	if is_instance_valid(modal) and modal.has_meta("journal_shared_shell"):
		var shared: Dictionary=modal.get_meta("journal_shared_shell")
		var content: VBoxContainer=shared.content
		var height:=minf(854.0/(424.0/378.0),51.0+content.get_combined_minimum_size().y+14.0)
		shared.panel.size=Vector2(378,maxf(90,height))
		shared.scroll.size=Vector2(350,maxf(1,shared.panel.size.y-65))
		return
	if _room302_studio_active():
		modal.scale = Vector2.ONE
		modal.layout_fullscreen(Rect2(Vector2.ZERO,size),_room302_safe_insets())
		return
	if is_instance_valid(modal) and modal.has_method("layout_panel"):
		modal.layout_panel(size)
		return
	if is_instance_valid(c3_device_panel):
		var compact: bool=_uses_compact_layout()
		c3_device_panel.configure_layout(size,compact)
		if compact:
			# Compact device presentation is an unscaled modal, not a miniature
			# world canvas. Gameplay/controller state and RPG geometry stay shared.
			c3_device_panel.scale=Vector2.ONE
			c3_device_panel.position=Vector2.ZERO
		else:
			var world_rect: Rect2=world_view.get_global_rect()
			var device_scale: float=minf(world_rect.size.x/960.0,world_rect.size.y/540.0)
			c3_device_panel.scale=Vector2.ONE*device_scale
			c3_device_panel.global_position=world_rect.position+(world_rect.size-Vector2(960,540)*device_scale)/2
		return
	if not is_instance_valid(modal_panel): return
	# Generic dialogs fit their contents. The scroll viewport still caps long
	# records, keeping the close row outside the scrolling body.
	var unit:=WorldOverlay.ui_scale(world_view.get_global_rect().size if world_frame.visible else size)
	if phone.visible:unit=maxf(WorldOverlay.MIN_UI_SCALE,phone.scale.x)
	modal_panel.scale=Vector2.ONE*unit
	var available:=size/unit
	var dialog_width := maxf(1,minf(580,(size.x-24)/unit))
	var dialog_limit := maxf(1,minf(700,(size.y-24)/unit))
	var natural_height := dialog_limit
	var content: VBoxContainer = modal_panel.get_meta("dialog_content",null)
	var column: VBoxContainer = modal_panel.get_meta("dialog_column",null)
	if is_instance_valid(content) and is_instance_valid(column) and not modal_panel.get_meta("fixed_action_layout",false):
		var chrome_height := modal_panel.get_theme_stylebox("panel").get_minimum_size().y
		var visible_rows := 0
		for row: Control in column.get_children():
			if not row.visible: continue
			visible_rows += 1
			if row is ScrollContainer: continue
			chrome_height += row.get_combined_minimum_size().y
		chrome_height += maxf(0,visible_rows-1)*column.get_theme_constant("separation")
		natural_height = maxf(180,chrome_height+content.get_combined_minimum_size().y)
	modal_panel.size = Vector2(dialog_width,minf(dialog_limit,natural_height))
	if modal_panel.get_meta("selected_surface","")=="journal":
		_size_journal_targets(modal,modal_panel.get_global_transform().get_scale().y)
		# The phone branch is the shared 378px overlay handled above. Retained
		# world journals keep their existing independent reading-layer geometry.
		modal_panel.size.x=maxf(1,minf(580,available.x*(0.86 if available.x<600 else 0.70)))
	elif modal_panel.get_meta("selected_surface","")=="dialogue":
		modal_panel.size.x=maxf(1,minf(580,available.x*(0.86 if available.x<600 else 0.57)))
	modal_panel.position=(size-modal_panel.size*unit)/2
	if modal_panel.get_meta("selected_surface","")=="dialogue":
		modal_panel.position.x=size.x-modal_panel.size.x*unit-size.x*.06
	_layout_toast()

func _size_journal_targets(journal:Control,display_scale:float)->void:
	var target:=ceilf(44.0/maxf(.01,display_scale))
	for control_name:String in ["JournalResume","JournalChapterMap"]:
		var button:=journal.find_child(control_name,true,false) as Button
		if is_instance_valid(button):button.custom_minimum_size.y=maxf(44,target)

func _schedule_refresh() -> void:
	if not await _content_ready(): return
	_validate_library_reveal()
	_sync_inventory_dock_input()
	if rebuild_pending: return
	rebuild_pending = true
	_refresh.call_deferred()

func _refresh() -> void:
	if not await _content_ready(): return
	rebuild_pending = false
	if State.d.is_empty(): return
	_sync_story_hosts()
	_validate_library_reveal()
	# Refresh authority without remounting or resetting the current draft.
	if is_instance_valid(modal) and modal.has_method("sync_authority"):
		if not modal.sync_authority(State.d): _close_modal(_room302_studio_active())
	var n: Dictionary = State.d.native
	if n.page=="control_center":
		n.page="phone_home"
		State.d.ui.controlCenterOpen=true
	var page: String = n.page
	# Preserve the source Photos mount baseline behind Control Center overlays.
	var photos_mounted := not mobile_world
	if photo_brightness_session.observe(page if photos_mounted else "",State.d.ui):
		State.act("lib_dim_photo")
	_refresh_phone_page(n,page)
	_refresh_inventory_dock()
	_refresh_control_center()
	if world and world.has_method("refresh_world"): world.refresh_world()
	_layout()
	if is_instance_valid(phone_object_pickup): phone_object_pickup.after_refresh()

func _refresh_phone_page(n: Dictionary,page: String) -> void:
	var previous_page := phone_scroll_page
	# Keep destination changes: the builders also route/reset app-local sessions.
	# Repeated hidden updates can share the existing subtree until it is shown.
	# Reset/import replaces the state owner, so its old views must be rebound.
	# App pages can own delayed gameplay callbacks. Preserve their original
	# rebuild/cancel lifecycle; retain only audited passive destinations. The
	# prologue homepage also owns the gear tween and must keep that lifecycle.
	var passive: bool=page in ["phone_home","settings"] and str(State.d.actOne.phase)!="prologue"
	var hidden: bool=(mobile_world and _has_world_scene()) or _activity_owns_scene()
	if passive and hidden and page==phone_scroll_page and is_same(phone_page_state,State.d) and page_body.get_child_count()>0:
		phone_page_dirty=true
		return
	phone_page_dirty=false
	phone_page_state=State.d
	# A new phone destination starts at its top. Same-page state refreshes keep
	# the player's scroll position, including open overlay/brightness updates.
	if page != phone_scroll_page:
		phone_scroll.scroll_vertical = 0
		phone_scroll_page = page
	var view: Dictionary = State.get_view(page)
	view["actions"] = State.get_actions(page)
	view["previous_phone_page"] = previous_page
	status_label.text = "7:55  ·  %s  ·  %d%%" % ["校园网" if State.d.networkMode == "campus_wifi" else "移动网络",int(State.d.phoneBattery.percent)]
	title_label.text = str(view.get("title","7:55"))
	chapter_label.text = "7:55   /   CHAPTER %s%s" % [str(int(n.chapter))," · DEV" if State.developer_mode else ""]
	quest_label.text = "当前任务  ·  " + State.objective()
	for child in page_body.get_children():
		page_body.remove_child(child)
		child.queue_free()
	var custom_body: Control
	if phone_builder == null and ResourceLoader.exists("res://scripts/ui/phone_pages.gd"):
		phone_builder = load("res://scripts/ui/phone_pages.gd").new()
		phone_builder.connect("action_requested",_on_phone_action)
		phone_builder.brightness_preview_requested.connect(_preview_phone_brightness)
		phone_builder.local_notice_shown.connect(_on_local_phone_notice_shown)
		phone_builder.connect("page_requested",_on_phone_page)
		if phone_builder.has_signal("presentation_requested"): phone_builder.connect("presentation_requested",_play_presentation_cue)
		if phone_builder.has_signal("document_requested"): phone_builder.connect("document_requested",_open_phone_document)
	var later_page: bool=_uses_later_phone_builder(page)
	if later_page and later_phone_builder == null and ResourceLoader.exists(LATER_PHONE_BUILDER_SCRIPT):
		later_phone_builder = load(LATER_PHONE_BUILDER_SCRIPT).new()
		later_phone_builder.connect("action_requested",_on_phone_action)
		later_phone_builder.connect("page_requested",_on_phone_page)
		if later_phone_builder.has_signal("presentation_requested"): later_phone_builder.connect("presentation_requested",_play_presentation_cue)
	if phone_builder:
		phone_builder.entry_session=State.get_phone_entry_session()
	var source_entry_loading: bool=phone_builder!=null and phone_builder.entry_session.family=="zjuding" and phone_builder.entry_session.phase!="ready"
	if later_page and later_phone_builder and not source_entry_loading: custom_body = later_phone_builder.build(page,view,State.d)
	if custom_body == null and phone_builder: custom_body = phone_builder.build(page,view,State.d)
	var bare := page in ["alarm","desktop","ending"]
	status_row.visible = false
	quest_label.visible = false
	footer_row.visible = false
	phone_padding.visible = not bare
	if is_instance_valid(phone_chrome):
		phone_chrome.refresh(State.d)
		if custom_body != null and custom_body.get_meta("reading_without_inventory", false):
			phone_chrome.inventory.hide()
	header_row.visible = custom_body == null and not bare
	var handled_action_ids: Array = []
	var fallback_parent: Control=page_body
	if custom_body==null and page in ["c4_notes","c4_device","c3_lake"]:
		# Keep the authored left-side bag; only this fallback reading surface
		# reserves its occupied column. Actions share the same safe text edge.
		var reading_margin:=MarginContainer.new();reading_margin.name="FallbackReadingMargin"
		reading_margin.add_theme_constant_override("margin_right",12)
		page_body.add_child(reading_margin)
		var reading_column:=VBoxContainer.new();reading_column.add_theme_constant_override("separation",8)
		reading_margin.add_child(reading_column);fallback_parent=reading_column
	if custom_body:
		custom_body.z_index = 65 if page=="control_center" else 0
		if page == "cc98":
			# Off-tree labels still cache the default font. Prime the existing
			# phone theme before tree-entry layout shapes the complete forum.
			custom_body.theme = phone.theme
			custom_body.propagate_notification(Control.NOTIFICATION_THEME_CHANGED)
		page_body.add_child(custom_body)
		handled_action_ids = custom_body.get_meta("handled_action_ids",[])
		if (page == "phone_home" or page == "desktop") and not custom_body.get_meta("handles_app_grid",false): _add_app_grid(page_body)
	else:
		if view.has("art") and preload("res://scripts/presentation/source_tiled_texture.gd").supports(State.asset(str(view.art))):
			var artwork=preload("res://scripts/presentation/source_tiled_view.gd").new()
			artwork.name="SourceTiledNarrativeArt"
			artwork.configure(State.asset(str(view.art)),bool(view.get("mirror_art",false)))
			artwork.custom_minimum_size=Vector2(378,180)
			fallback_parent.add_child(artwork)
		elif view.has("art") and ResourceLoader.exists(State.asset(str(view.art))):
			var artwork := TextureRect.new()
			artwork.texture = load(State.asset(str(view.art)))
			artwork.flip_h = bool(view.get("mirror_art",false))
			artwork.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
			artwork.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
			artwork.custom_minimum_size = Vector2(378,180)
			fallback_parent.add_child(artwork)
		var body := _label(str(view.get("body","")),19)
		body.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		body.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		var body_inset:=maxi(int(view.get("body_inset",0)),0)
		if body_inset>0:
			var body_margin:=MarginContainer.new()
			body_margin.add_theme_constant_override("margin_left",body_inset)
			body_margin.add_theme_constant_override("margin_right",body_inset)
			fallback_parent.add_child(body_margin);body_margin.add_child(body)
		else: fallback_parent.add_child(body)
		for row in view.get("rows",[]):
			if row is Dictionary:
				var block := _label(str(row.get("title",""))+"\n"+str(row.get("body","")),17)
				block.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
				fallback_parent.add_child(block)
			else:
				var line := _label(str(row),17)
				line.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
				fallback_parent.add_child(line)
		if page == "phone_home" or page == "desktop":
			_add_app_grid(page_body)
	for action in view.actions:
		if custom_body and (custom_body.get_meta("handles_all_actions",false) or page == "phone_home"): continue
		if handled_action_ids.has(str(action.id)): continue
		var copy: Dictionary = action.duplicate(true)
		var button := _button(str(action.get("label",action.id)),func(): _invoke_action(copy))
		button.disabled = bool(action.get("disabled",false))
		fallback_parent.add_child(button)
	# Reconstructed phone apps own their viewport and inner scrolling. A second
	# scene-return row below them scrolls the entire phone, including its header.
	# The shared bottom-right PhoneWorldReturn already exposes that same action.
	if not str(n.scene).is_empty() and not (custom_body and custom_body.get_meta("source_page",false)):
		fallback_parent.add_child(_button("返回现场",_show_world_mobile))

func _add_app_grid(parent: Control) -> void:
	var grid := GridContainer.new()
	grid.columns = 3
	grid.add_theme_constant_override("h_separation",8)
	grid.add_theme_constant_override("v_separation",8)
	parent.add_child(grid)
	for page in State.get_pages():
		if str(page.id) in ["phone_home","desktop","alarm"]: continue
		var target := str(page.id)
		var button := _button(str(page.get("label",target)),func(): _close_modal(); State.open_page(target),Vector2(119,64))
		grid.add_child(button)

func _open_chapter4_floor_selection(config: Dictionary) -> bool:
	if is_instance_valid(active_game) or is_instance_valid(world_effect):return false
	var issued: bool=false
	for module in State.modules:
		if module.has_method("_post_stair_floor_allowed") and module.pending.get("action","")=="c4_floor_select" and module.pending.get("token","")==config.get("session","missing"):
			issued=true;break
	if not issued:return false
	var panel:Control=load("res://scripts/ui/chapter4_floor_panel.gd").new()
	if not panel.configure(config,func():return State.d,font) or not panel.valid_context():panel.free();return false
	_close_modal()
	if is_instance_valid(modal):panel.free();return false
	modal_previous_focus=weakref(world)
	modal=panel;modal_panel=panel.frame
	panel.close_requested.connect(_close_modal)
	panel.cancelled.connect(func(token:String):State.act("c4_cancel_floor_selection",{"session":token}))
	panel.selected_destination.connect(func(value:Dictionary):
		if modal!=panel:return
		# Submission retires only the selection UI. The controller creates a
		# distinct timed ride session and remains sole arrival authority.
		_close_modal();State.act("c4_floor_select",value)
	)
	add_child(panel);_show_world_mobile();_layout_modal();_sync_inventory_dock_input();return true

func _open_chapter4_power(current: Dictionary) -> bool:
	if is_instance_valid(active_game) or is_instance_valid(world_effect):return false
	var panel:Control=load("res://scripts/ui/chapter4_power_panel.gd").new()
	if not panel.configure(current,State.content("chapter4-755.content.json").lightGrid,font,func():return State.d):panel.free();return false
	_close_modal()
	if is_instance_valid(modal):panel.free();return false
	modal_previous_focus=weakref(world)
	modal=panel;modal_panel=panel.frame
	panel.close_requested.connect(_close_modal)
	panel.toggle_requested.connect(func(zone:String):
		if modal!=panel:return
		var result:Dictionary=State.act("c4_toggle_"+zone)
		if is_instance_valid(panel) and modal==panel:panel.resolve(State.d,result)
	)
	panel.lock_requested.connect(func():
		if modal!=panel:return
		var result:Dictionary=State.act("c4_lock_power")
		if is_instance_valid(panel) and modal==panel:panel.resolve(State.d,result)
	)
	add_child(panel);_show_world_mobile();_layout_modal();_sync_inventory_dock_input();return true

func _open_chapter4_clock(current: Dictionary) -> bool:
	_close_modal()
	if is_instance_valid(modal):return false
	var request:Dictionary=State.act("c4_clock_begin")
	if not request.has("clock"):return false
	var panel:Control=load("res://scripts/ui/chapter4_clock_panel.gd").new()
	if not panel.configure(State.d,request.clock,font):panel.free();return false
	var focused=get_viewport().gui_get_focus_owner();modal_previous_focus=weakref(focused) if focused!=null else null
	modal=panel;modal_panel=panel.physical
	panel.close_requested.connect(_close_modal)
	panel.intent_requested.connect(func(event:Dictionary):
		if modal!=panel:return
		var result:Dictionary=State.act("c4_clock_event",{"session":panel.session,"event":event})
		if is_instance_valid(panel) and modal==panel:panel.resolve(State.d,result)
	)
	panel.cancel_requested.connect(func(session:Dictionary):State.act("c4_clock_cancel",{"session":session}))
	panel.submit_requested.connect(func(value:Dictionary):
		var result:Dictionary=State.act("c4_clock_set",value)
		if is_instance_valid(panel) and modal==panel:panel.resolve(State.d,result)
	)
	add_child(panel);_show_world_mobile();_layout_modal();_sync_inventory_dock_input();return true

func _open_chapter4_device(id: String, current: Dictionary) -> bool:
	var paths := {"media_alignment":"res://scripts/objects/room302_studio_panel.gd","positioning_calibration":"res://scripts/objects/room201_press_panel.gd","archive_index":"res://scripts/objects/room301_archive_panel.gd"}
	var exclusive: bool = paths.has(id)
	var device: Control = load(paths.get(id,"res://scripts/ui/chapter4_device_panel.gd")).new()
	if not device.configure(id,current,font):
		device.free()
		return false
	# Page-intent signals carry a snapshot. Track the real State owner so a
	# same-scene ordinary reload still retires the old archive interaction.
	if id == "archive_index": device.authority_owner=State.d
	_close_modal()
	if is_instance_valid(modal):
		device.free()
		return false
	_cancel_world_effect()
	var previous_focus = get_viewport().gui_get_focus_owner()
	_cancel_surface_gestures()
	modal_previous_focus = weakref(previous_focus) if previous_focus != null else null
	modal = device
	modal_panel = device.frame
	device.close_requested.connect(func():
		if is_instance_valid(device) and modal == device: _close_modal()
	)
	if exclusive: _begin_room302_studio(device)
	if id == "archive_index":
		world.chapter4_layers.archive_motion.open(State.d)
		var archive_serial: int=world.chapter4_layers.archive_motion.serial
		device.world_handoff_requested.connect(func(fresh: bool):
			if is_instance_valid(device) and modal==device: _finish_room301_handoff.call_deferred(fresh,archive_serial)
		)
	if id == "positioning_calibration":
		device.press_event_requested.connect(func(event: Dictionary):
			if not is_instance_valid(device) or modal != device: return
			if not device.sync_authority(State.d):
				_close_modal(true)
				return
			var result: Dictionary = State.act("c4_plate_press_event",event)
			if is_instance_valid(device) and modal == device: device.resolve_press_event(State.d,result)
		)
	if id == "media_alignment":
		device.studio_event_requested.connect(func(event: Dictionary):
			if not is_instance_valid(device) or modal != device: return
			if not device.sync_authority(State.d):
				_close_modal(true)
				return
			var result: Dictionary = State.act("c4_media_studio_event",event)
			if is_instance_valid(device) and modal == device: device.resolve_studio_event(State.d,result)
		)
	device.submit_requested.connect(func(action: String,value: Dictionary,serial: int):
		if not is_instance_valid(device) or modal != device: return
		if exclusive and not device.sync_authority(State.d):
			_close_modal(true)
			return
		var result: Dictionary = State.act(action,value)
		if is_instance_valid(device) and modal == device:
			device.resolve_submission(serial,State.d,result)
	)
	add_child(device)
	if exclusive: _layout_modal()
	else: _show_world_mobile()
	if is_instance_valid(phone_chrome): phone_chrome.set_input_blocked(true)
	return true

func _finish_room301_handoff(fresh: bool, serial: int) -> void:
	if not is_instance_valid(world) or world.chapter4_layers == null: return
	if world.chapter4_layers.archive_motion.serial!=serial: return
	if is_instance_valid(modal) or is_instance_valid(active_game) or not world_frame.is_visible_in_tree():
		world.chapter4_layers.archive_motion.cancel()
		return
	world.chapter4_layers.archive_motion.close(fresh,State.d)

func _room302_studio_active() -> bool:
	return is_instance_valid(room302_studio) and modal == room302_studio

func _begin_room302_studio(device: Control) -> void:
	# Shared fullscreen ownership for the 302 studio and 201 physical press.
	room302_studio = device
	room302_shell_restore = {"size":size,"world_input_disabled":world_viewport.gui_disable_input,"visibility":{}}
	# The world has its own focus owner. Preserve it when root UI had none.
	if modal_previous_focus == null:
		var focused: Control = world_viewport.gui_get_focus_owner()
		if focused != null: modal_previous_focus = weakref(focused)
	for control: Control in [phone,world_frame,mobile_back,phone_world_return,world_tasks,world_mode,inventory_handle,inventory_dock,chapter_label,toast]:
		room302_shell_restore.visibility[control] = control.visible
		control.hide()
	_cancel_surface_gestures()
	world_viewport.gui_disable_input = true
	device.set_input_mode(room302_input_mode)
	_sync_inventory_dock_input()

func _restore_room302_shell() -> void:
	if room302_shell_restore.is_empty(): return
	var restore: Dictionary = room302_shell_restore
	room302_studio = null
	room302_shell_restore = {}
	for control: Control in restore.visibility:
		if is_instance_valid(control): control.visible = restore.visibility[control] and (control != toast or toast_time > 0)
	# Resize the restored shell once, never its hidden exploration camera.
	if size != restore["size"]: _layout()
	world_viewport.gui_disable_input = bool(restore.world_input_disabled)

func _world_safe_insets() -> Vector4:
	# Native screens expose physical safe bounds; the existing conversion maps
	# them to root UI units. WebDisplay already makes the root CSS-sized.
	if not OS.has_feature("web"): return _room302_safe_insets()
	var encoded: Variant=JavaScriptBridge.eval("""(() => {
		const probe = document.createElement('div');
		probe.style.cssText = 'position:fixed;visibility:hidden;pointer-events:none;padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px)';
		document.body.appendChild(probe);
		const css = getComputedStyle(probe);
		const values = [css.paddingLeft, css.paddingTop, css.paddingRight, css.paddingBottom].map(value => parseFloat(value) || 0);
		probe.remove();
		return JSON.stringify(values);
	})()""",true)
	if not encoded is String: return Vector4.ZERO
	var values: Variant=JSON.parse_string(encoded)
	if not values is Array or values.size()!=4: return Vector4.ZERO
	return Vector4(maxf(0,float(values[0])),maxf(0,float(values[1])),maxf(0,float(values[2])),maxf(0,float(values[3])))

func _room302_safe_insets() -> Vector4:
	# Unsupported desktop/headless backends return an empty safe area. Convert
	# a platform screen-space area into this window's unscaled UI coordinates.
	var safe := Rect2(DisplayServer.get_display_safe_area())
	var window_rect := Rect2(Vector2(DisplayServer.window_get_position()),Vector2(DisplayServer.window_get_size()))
	if not safe.has_area() or not window_rect.has_area(): return Vector4.ZERO
	var visible := safe.intersection(window_rect)
	if not visible.has_area(): return Vector4.ZERO
	var ratio := size / window_rect.size
	return Vector4(maxf(0,visible.position.x-window_rect.position.x)*ratio.x,maxf(0,visible.position.y-window_rect.position.y)*ratio.y,maxf(0,window_rect.end.x-visible.end.x)*ratio.x,maxf(0,window_rect.end.y-visible.end.y)*ratio.y)

func _room302_observe_input(event: InputEvent) -> void:
	if event is InputEventScreenTouch or event is InputEventScreenDrag:
		room302_input_mode = "touch"
	elif event is InputEventKey or ((event is InputEventMouseButton or event is InputEventMouseMotion) and event.device != InputEvent.DEVICE_ID_EMULATION):
		room302_input_mode = "keyboard"
	if _room302_studio_active(): modal.set_input_mode(room302_input_mode)

func _invoke_action(action: Dictionary) -> void:
	if str(action.get("id",""))=="c4_clock_set":
		_open_chapter4_clock(State.d);return
	# Existing phone action lists must never reopen the retired generic form.
	if str(action.get("id","")).begins_with("c4_solve_"):
		_open_chapter4_device(str(action.id).trim_prefix("c4_solve_"),State.d)
		return
	if action.has("input") or action.has("inputs"):
		_show_form(action)
	else: State.act(str(action.id),action.get("value"))

func _phone_journal_base(title: String) -> VBoxContainer:
	_close_modal()
	var previous_focus: Control=get_viewport().gui_get_focus_owner()
	_cancel_surface_gestures()
	modal_previous_focus=weakref(previous_focus) if previous_focus!=null else null
	var builder: RefCounted=load("res://scripts/ui/phone_pages.gd").new()
	var shared: Dictionary=PhoneOverlayShell.create(builder,title,_close_modal,90,"Journal")
	shared.backdrop.name="JournalDropdownBackdrop"
	# Pointer entry matches Control Center: no pre-focused close ring.
	# The nonvisual modal owns keys; Tab begins at the real shared close.
	shared.backdrop.focus_mode=Control.FOCUS_NONE
	modal=PhoneOverlayShell.wrap(builder,shared.root)
	modal.name="NativeModalOverlay";modal.z_index=65;modal.focus_mode=Control.FOCUS_ALL
	modal.theme=NativeUi.make_theme(Typography.body_font(),13,13)
	modal_panel=shared.panel;modal_panel.name="NativeModalPanel"
	modal_panel.set_meta("selected_surface","journal")
	modal_notice_slot=null
	var scroll:=ScrollContainer.new();scroll.name="JournalScroll"
	scroll.position=Vector2(14,51);scroll.size=Vector2(350,100)
	scroll.horizontal_scroll_mode=ScrollContainer.SCROLL_MODE_DISABLED;scroll.follow_focus=true
	modal_panel.add_child(scroll)
	var content:=VBoxContainer.new();content.size_flags_horizontal=Control.SIZE_EXPAND_FILL
	content.add_theme_constant_override("separation",10);scroll.add_child(content)
	shared.scroll=scroll;shared.content=content;shared.builder=builder
	modal.set_meta("journal_shared_shell",shared)
	modal_panel.set_meta("dialog_content",content)
	phone.add_child(modal)
	content.minimum_size_changed.connect(_layout_modal.call_deferred)
	_layout_modal();modal.grab_focus()
	phone_chrome.set_input_blocked(true);_sync_inventory_dock_input()
	return content

func _modal_base(title: String,surface: String="paper",preserve_departure: bool=false) -> VBoxContainer:
	# Choose the journal shell by the visible surface in every chapter.
	# World journals retain their landscape reading layer and return behavior.
	if surface=="selected_journal" and phone.visible:
		return _phone_journal_base(title)
	# C1 system/form prompts share phone-paper styling. Authored dialogue,
	# task pages and every later world/document surface keep their own renderer.
	var phone_prompt:bool=surface=="paper" and State.d.get("runtimeMode","phone")=="phone" and int(State.d.native.chapter)==1
	if is_instance_valid(world): world.cancel_exploration_gestures()
	if not preserve_departure or not _theater_departure_active(): _cancel_world_effect()
	_close_modal(_room302_studio_active())
	var previous_focus = get_viewport().gui_get_focus_owner()
	_cancel_surface_gestures()
	modal_previous_focus = weakref(previous_focus) if previous_focus != null else null
	modal = ColorRect.new()
	NativeUi.enable_scale_aware_text(modal)
	modal.name = "NativeModalOverlay"
	modal.focus_mode = Control.FOCUS_ALL
	modal.mouse_filter = Control.MOUSE_FILTER_STOP
	modal.theme = NativeUi.make_theme(Typography.body_font(),16,16)
	# Global dialogs sit outside the simulated phone glass. Phone apps,
	# documents and the in-phone Control Center keep their brightness veil.
	modal.z_index = 300
	if is_instance_valid(phone_chrome): phone_chrome.set_input_blocked(true)
	modal.color = Color(0.13,0.14,0.13,0.42) if phone_prompt or surface=="selected_journal" else (Color.TRANSPARENT if surface.begins_with("selected_") else Color(0.03,0.06,0.08,0.66 if surface!="paper" else 0.76))
	modal.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	add_child(modal)
	var panel: PanelContainer
	if phone_prompt:
		panel=PanelContainer.new();panel.set_meta("phone_ui_scope",true);panel.set_meta("phone_prompt",true)
		panel.add_theme_stylebox_override("panel",PhoneNotice.dialog_style())
	elif surface.begins_with("selected_"):
		panel = PanelContainer.new()
		if surface=="selected_dialogue": panel.add_theme_stylebox_override("panel",PhoneNotice.dialog_style(Vector2(8,8)))
		else: SelectedUi.apply_paper_panel(panel,Vector2(8,8))
		panel.set_meta("selected_surface",surface.trim_prefix("selected_"))
		if surface=="selected_journal": panel.set_meta("phone_ui_scope",true)
	elif surface in ["notebook","loose_sheet"]:
		panel = preload("res://scripts/ui/campus_notebook_panel.gd").new()
		panel.mode = surface
	else:
		panel = preload("res://scripts/ui/campus_paper_panel.gd").new()
		panel.set_meta("tactile_paper_ink",true)
		panel.add_theme_stylebox_override("panel",preload("res://scripts/ui/paper_ink_material.gd").panel_style(Vector2(16,16)))
	modal_panel = panel
	panel.name = "NativeModalPanel"
	modal.add_child(panel)
	var box := VBoxContainer.new()
	box.add_theme_constant_override("separation",12)
	panel.add_child(box)
	var header := HBoxContainer.new()
	box.add_child(header)
	var label := _label(title,NativeUi.FONT_TITLE)
	label.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	label.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	if surface=="notebook":
		var title_index:=PanelContainer.new();title_index.name="NotebookPageIndex"
		title_index.size_flags_horizontal=Control.SIZE_SHRINK_BEGIN
		title_index.size_flags_vertical=Control.SIZE_SHRINK_CENTER
		label.autowrap_mode=TextServer.AUTOWRAP_OFF
		title_index.add_theme_stylebox_override("panel",CampusMaterial.panel_style("placard",{},Vector2(12,6)))
		label.add_theme_color_override("font_color",CampusMaterial.PAPER)
		Typography.apply_body(label);label.add_theme_font_size_override("font_size",18)
		title_index.add_child(label);header.add_child(title_index)
		var title_space:=Control.new();title_space.size_flags_horizontal=Control.SIZE_EXPAND_FILL;header.add_child(title_space)
	else: header.add_child(label)
	var close_button := _button("关闭",_close_modal,Vector2(70,44))
	close_button.name="NativeModalClose"
	# Header chrome keeps its compact 70px hit target and original inset.
	close_button.set_meta("tactile_keep_layout",true)
	if surface in ["paper","notebook"]: close_button.set_meta("tactile_variant","ghost")
	close_button.size_flags_vertical=Control.SIZE_SHRINK_CENTER
	NativeUi.apply_button(close_button,CampusMaterial.PAPER,CampusMaterial.INK,CampusMaterial.PAPER_EDGE,0,1,16,Vector2(12,8))
	if phone_prompt:
		Typography.apply_display(label);label.add_theme_color_override("font_color",PhoneNotice.INK)
		NativeUi.apply_button(close_button,PhoneNotice.PAPER,PhoneNotice.INK,PhoneNotice.INK,0,2,16,Vector2(12,8))
	if surface.begins_with("selected_") and surface!="selected_journal":
		var selected_surface:=surface.trim_prefix("selected_")
		SelectedUi.apply_label(label,selected_surface,"heading")
		SelectedUi.apply_button(close_button,selected_surface)
		box.add_theme_constant_override("separation",8)
	header.add_child(close_button)
	modal_notice_slot=Control.new()
	modal_notice_slot.name="NativeModalNotice"
	modal_notice_slot.mouse_filter=Control.MOUSE_FILTER_IGNORE
	modal_notice_slot.hide()
	box.add_child(modal_notice_slot)
	modal_notice_slot.item_rect_changed.connect(_layout_toast)
	var scroll := ScrollContainer.new()
	scroll.size_flags_vertical = Control.SIZE_EXPAND_FILL
	scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	if surface == "loose_sheet":
		# Keep item text at a stable wrap width while the dialog measures its height.
		scroll.vertical_scroll_mode = ScrollContainer.SCROLL_MODE_RESERVE
	box.add_child(scroll)
	if surface=="selected_journal": NativeJournalView.style_modal(panel,label,close_button,scroll)
	var content := VBoxContainer.new()
	content.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	content.add_theme_constant_override("separation",10)
	scroll.add_child(content)
	panel.set_meta("dialog_content",content)
	panel.set_meta("dialog_column",box)
	# Text wrapping settles after width assignment, so recalculate after the
	# container reports its actual minimum, not from character-count guesses.
	content.minimum_size_changed.connect(_layout_modal.call_deferred)
	_layout_modal()
	modal.grab_focus()
	_sync_inventory_dock_input()
	return content

func _modal_focus_controls(parent: Node, result: Array[Control]) -> void:
	for child in parent.get_children():
		if child is Control and child.is_visible_in_tree() and child.focus_mode != Control.FOCUS_NONE:
			if not child is BaseButton or not child.disabled: result.append(child)
		_modal_focus_controls(child,result)

func _input(event: InputEvent) -> void:
	if flc_entry_mode:return
	_room302_observe_input(event)
	_sync_inventory_dock_input()
	if not _room302_studio_active() and is_instance_valid(world) and (world.handle_root_kayak_pointer(event) or world.handle_root_exploration_pointer(event)):
		get_viewport().set_input_as_handled(); return
	if not is_instance_valid(modal) or not event is InputEventKey or not event.pressed: return
	if modal.has_method("handle_key") and modal.handle_key(event):
		get_viewport().set_input_as_handled();return
	# OptionButton popups own their own keyboard navigation while open.
	for choice in modal.find_children("*","OptionButton",true,false):
		if choice.get_popup().visible: return
	if event.keycode == KEY_ESCAPE:
		if is_instance_valid(object_focus):object_focus.request_close()
		else:_close_modal()
		get_viewport().set_input_as_handled()
		return
	var focused = get_viewport().gui_get_focus_owner()
	if event.keycode == KEY_TAB:
		var controls: Array[Control] = []
		_modal_focus_controls(modal,controls)
		if controls.is_empty(): modal.grab_focus()
		else:
			var index = controls.find(focused)
			if index < 0: index = 0 if event.shift_pressed else -1
			controls[posmod(index+(-1 if event.shift_pressed else 1),controls.size())].grab_focus()
		get_viewport().set_input_as_handled()
	elif focused == null or (focused != modal and not modal.is_ancestor_of(focused)):
		modal.focus_mode = Control.FOCUS_ALL
		modal.grab_focus()
		get_viewport().set_input_as_handled()

func _close_modal(force_studio: bool = false) -> void:
	if is_instance_valid(object_focus):
		# Callers that replace a modal rely on synchronous disposal. The user's
		# back button and Escape instead request the reversible camera transition.
		object_focus.request_close(true)
		return
	if not (force_studio and _room302_studio_active()) and is_instance_valid(modal) and modal.has_method("can_close") and not modal.can_close(): return
	if _room302_studio_active(): room302_studio.cancel_input()
	if is_instance_valid(modal) and is_instance_valid(world): world.cancel_exploration_gestures()
	if is_instance_valid(modal) and modal.has_method("dispose_session"): modal.dispose_session()
	var closing_device: Control=c3_device_panel
	c3_device_panel=null
	if is_instance_valid(closing_device) and closing_device.has_method("dismiss"): closing_device.dismiss()
	var closed_item := inspected_item_id
	inspected_item_id=""
	if is_instance_valid(modal):
		modal.get_parent().remove_child(modal)
		modal.queue_free()
	modal = null
	_restore_room302_shell()
	_sync_inventory_dock_input()
	modal_panel = null
	modal_notice_slot = null
	_layout_toast()
	var restored_control := false
	if modal_previous_focus != null:
		var previous_focus = modal_previous_focus.get_ref()
		if is_instance_valid(previous_focus) and previous_focus is Control and previous_focus.is_inside_tree() and previous_focus.is_visible_in_tree() and previous_focus.focus_mode != Control.FOCUS_NONE:
			previous_focus.grab_focus()
			restored_control = true
	modal_previous_focus = null
	# Item inspection returns to its still-open bag. World focus is only the
	# fallback for a vanished/hidden originating control or a world interaction.
	if not restored_control: _focus_world_surface.call_deferred()
	if closed_item=="decoyPaper":
		var story_owned: bool=is_instance_valid(c3_narrative_host) and c3_narrative_host.has_method("inspector_closed") and c3_narrative_host.inspector_closed(closed_item)
		if not story_owned and is_instance_valid(audio_director): audio_director.cue("theater_decoy_inspect_closed")
	if is_instance_valid(phone_chrome): phone_chrome.set_input_blocked(is_instance_valid(active_game) or is_instance_valid(phone_document))

func _open_c3_device(kind: String, fresh_chest_scan := false) -> void:
	if is_instance_valid(modal) or is_instance_valid(active_game) or is_instance_valid(phone_document): return
	if not is_instance_valid(world) or world._interaction_presentation_blocks(): return
	if not world_frame.is_visible_in_tree(): _show_world_mobile()
	# A world device returns keyboard control to its originating SubViewport,
	# rather than a stale phone/root focus owner after Escape.
	_cancel_surface_gestures()
	modal_previous_focus=weakref(world)
	modal=Control.new()
	modal.name="C3WorldDeviceOverlay"
	modal.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	modal.mouse_filter=Control.MOUSE_FILTER_STOP
	modal.focus_mode=Control.FOCUS_ALL
	modal.z_index=300
	add_child(modal)
	var canteen_device: bool=kind.begins_with("drink:") or kind in ["menu","bike"]
	var panel_script: String="res://scripts/ui/theater_chest_closeup.gd" if kind=="chest" else "res://scripts/ui/c3_canteen_device_panel.gd" if canteen_device else "res://scripts/ui/c3_mixer_panel.gd" if kind=="mixer" else "res://scripts/ui/c3_theater_device_panel.gd"
	c3_device_panel=load(panel_script).new()
	if kind=="chest":c3_device_panel.set_meta("scan_just_accepted",fresh_chest_scan)
	c3_device_panel.name="C3WorldDevicePanel"
	modal.add_child(c3_device_panel)
	var opened_panel: Control=c3_device_panel
	c3_device_panel.closed.connect(func(reason: String):
		if c3_device_panel!=opened_panel:return
		if kind=="chest" and is_instance_valid(object_focus):
			object_focus.request_close(reason in ["context_changed","focus_lost","hidden"])
			return
		c3_device_panel=null
		_close_modal())
	# Pause only the ordinary shell notice before this device takes its row.
	_sync_notice_remaining();_hide_notice_surface()
	world.subtitle="";world.subtitle_left=0
	var reader:=func() -> Dictionary: return State.d
	var opened: bool=c3_device_panel.setup(kind,reader,_dispatch_c3_device_action,_c3_device_feedback,State.toggle_mode) if canteen_device else c3_device_panel.setup(reader,_dispatch_c3_device_action,_c3_device_feedback) if kind=="mixer" else c3_device_panel.setup(kind,reader,_dispatch_c3_device_action,_c3_device_feedback)
	if not opened: _close_modal(); return
	world.move_target=Vector2.INF
	world.touch_axis=Vector2.ZERO
	world.walk_clock=0
	if is_instance_valid(phone_chrome): phone_chrome.set_input_blocked(true)
	_layout_modal()
	modal.grab_focus()
	if kind=="chest":
		object_focus=preload("res://scripts/presentation/world_object_focus.gd").new()
		add_child(object_focus)
		object_focus.finished.connect(func():
			object_focus=null
			_close_modal())
		# Source geometry is the camera anchor; it cannot relocate the player
		# or change the scanner's source proximity and item validation.
		var chest_bounds:=Rect2()
		for target: Dictionary in State.get_targets("theater_interior"):
			if str(target.get("id","")) in ["theater_prop_box","theater_prop_scanner"] and target.get("bounds") is Array:
				var b: Array=target.bounds
				var bounds:=Rect2(float(b[0]),float(b[1]),float(b[2]),float(b[3]))
				chest_bounds=chest_bounds.merge(bounds) if chest_bounds.has_area() else bounds
		if not chest_bounds.has_area():chest_bounds=Rect2(world.player-Vector2.ONE,Vector2.ONE*2)
		object_focus.setup(world,c3_device_panel,reader,chest_bounds)

func _show_apps() -> void:
	_close_modal()
	world_page_origin_scene=""
	State.open_page("phone_home")

func _toggle_world_inventory() -> void:
	if not inventory_handle.is_visible_in_tree() or _inventory_dock_input_blocked(): return
	_cancel_surface_gestures(true)
	compact_inventory_open=not compact_inventory_open
	var play_rect:=get_global_transform().affine_inverse()*world_view.get_global_rect()
	_layout_world_bag(play_rect,State.mode_switch_unlocked())
	if compact_inventory_open: inventory_handle.grab_focus()
	else: _focus_world_surface()

func _inventory_dock_available() -> bool:
	return inventory_buttons.get_child_count()>0 and not (State.d.flags.checkinDone and not State.d.actOne.inventoryRecovered)

func _inventory_dock_input_blocked() -> bool:
	if is_instance_valid(modal) or is_instance_valid(phone_document) or is_instance_valid(active_game) or bool(State.d.ui.controlCenterOpen) or State.story_input_locked(): return true
	if is_instance_valid(file_dialog) and file_dialog.visible: return true
	if is_instance_valid(world) and (world._interaction_presentation_blocks() or world.capture_mode): return true
	return is_instance_valid(world_effect) and world_effect.get_meta("blocks_input",false)

func _sync_inventory_dock_input() -> void:
	if not is_instance_valid(inventory_dock): return
	if is_instance_valid(active_game):
		inventory_dock.hide(); inventory_handle.hide()
		if is_instance_valid(world_tasks): world_tasks.hide()
		if is_instance_valid(world_mode):world_mode.hide()
	var blocked:=_inventory_dock_input_blocked()
	inventory_handle.disabled=blocked
	if is_instance_valid(world_tasks): world_tasks.disabled=blocked
	if is_instance_valid(world_mode):world_mode.disabled=blocked
	var navigation_blocked := _surface_navigation_blocked()
	# This retained phone control is also the explicit way to leave the shelf
	# reveal. Other dialogue, modal and device owners remain blocking.
	if is_instance_valid(mobile_back): mobile_back.disabled=_surface_navigation_blocked(not pending_library_reveal.is_empty())
	if is_instance_valid(phone_world_return): phone_world_return.disabled=navigation_blocked
	blocked=blocked or not inventory_dock.is_visible_in_tree()
	for button in inventory_buttons.get_children():
		if blocked and not button.disabled: button.cancel_gesture()
		button.disabled=blocked

func _refresh_inventory_dock() -> void:
	# Selection refreshes must preserve pointer ownership, focus, order and scroll.
	# Only ownership changes create/remove slots; the shared tap history stays put.
	var existing: Dictionary={}
	for button in inventory_buttons.get_children(): existing[button.item_id]=button
	var catalog = State.content("items.config.json")
	for item in catalog:
		var id:=str(item.id)
		if not State.d.items.get(id,false): continue
		if existing.has(id):
			_style_world_item(existing[id],str(State.d.native.get("selected_item",""))==id)
			existing.erase(id)
			continue
		var entry: Dictionary = item
		var button = load("res://scripts/ui/world_inventory_item.gd").new()
		button.name="WorldItem_"+id
		button.item_id = id
		button.text = ""
		button.tooltip_text=str(item.name)
		button.accessibility_name=str(item.name)
		button.custom_minimum_size = Vector2(44,44)
		button.clip_text=true
		button.text_overrun_behavior=TextServer.OVERRUN_TRIM_ELLIPSIS
		button.alignment=HORIZONTAL_ALIGNMENT_LEFT
		_style_world_item(button,str(State.d.native.get("selected_item",""))==id)
		if is_instance_valid(phone_chrome):
			var icon: Control=phone_chrome._make_icon(button,id,28)
			icon.name="WorldItemArtwork"
			icon.position=Vector2(8,8)
		button.gestures=inventory_gestures
		# A rotated Web surface can extend past the unrotated GUI hover bounds.
		# Resolve releases on its visible world using the same drop target.
		button.touch_drop=func(point: Vector2,data: Variant) -> bool:
			return mobile_surface_rotation!=0 and world_view.drop_inventory_touch(point,data)
		button.can_combine=func(from_id: String,to_id: String) -> bool:
			return world_frame.is_visible_in_tree() and not _inventory_dock_input_blocked() and bool(State.d.items.get(from_id,false)) and bool(State.d.items.get(to_id,false))
		button.combination_requested.connect(_combine_inventory_items)
		button.selection_requested.connect(func(item_id: String):
			if not _inventory_dock_input_blocked(): State.select_item(item_id)
		)
		button.inspection_requested.connect(func(_id: String):
			if not _inventory_dock_input_blocked(): _inspect_item(entry)
		)
		button.drag_finished.connect(func(landed: bool): if not landed: State.feedback.emit("没有落在可使用的物品上，道具仍在物品栏。"))
		inventory_buttons.add_child(button)
	for button in existing.values():
		button.cancel_gesture()
		inventory_buttons.remove_child(button)
		button.queue_free()
	_sync_inventory_dock_input()

func _style_world_item(button: Button, selected: bool) -> void:
	Typography.apply_body(button)
	preload("res://scripts/ui/world_phone_launcher.gd").apply_slot_style(button,selected)
	button.set_meta("selected_item",selected)

func _inspect_item(item: Dictionary) -> void:
	var box := _modal_base(str(item.name),"loose_sheet")
	# Item dialogs live outside the phone tree; their UI still uses its flat controls.
	modal_panel.set_meta("phone_ui_scope",true)
	inspected_item_id=str(item.get("id",""))
	var catalog = JSON.parse_string(FileAccess.get_file_as_string("res://data/native/item_catalog.json"))
	var entry: Dictionary = catalog.get(str(item.id),{}) if catalog is Dictionary else {}
	var document: Dictionary = entry.get("document",{})
	if inspected_item_id=="bagNonPersonProof":
		_show_library_proof(box,document)
		return
	if is_instance_valid(phone_chrome):
		var artwork_row:=CenterContainer.new()
		artwork_row.custom_minimum_size.y=84
		box.add_child(artwork_row)
		var icon:Control=phone_chrome._make_icon(artwork_row,inspected_item_id,56)
		icon.custom_minimum_size=Vector2(56,56)
	var description := str(item.get("desc","")) # Canonical observation prose; never derive hints from uses[].target
	if not document.is_empty():
		description = str(document.get("heading",item.name))+"\n\n"
		for field in document.get("fields",[]): description += str(field.label)+"："+str(field.value)+"\n"
		description += "\n"+"\n".join(document.get("body",[]))+"\n\n"+str(document.get("footer",""))
	var text := _label(description,19)
	text.name="InventoryObservation"
	text.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	box.add_child(text)

func _show_library_proof(box: VBoxContainer,document: Dictionary) -> void:
	var fields:=GridContainer.new()
	fields.name="LibraryProofFields"
	fields.columns=2
	fields.add_theme_constant_override("h_separation",16)
	fields.add_theme_constant_override("v_separation",8)
	box.add_child(fields)
	for field:Dictionary in document.fields:
		var caption:=_label(str(field.label),15,Color("766B58"))
		caption.vertical_alignment=VERTICAL_ALIGNMENT_CENTER
		fields.add_child(caption)
		var value:=_label(str(field.value),17)
		value.autowrap_mode=TextServer.AUTOWRAP_WORD_SMART
		value.size_flags_horizontal=Control.SIZE_EXPAND_FILL
		if field.label=="认证结论":
			var seal:=PanelContainer.new()
			seal.name="LibraryProofSeal"
			seal.size_flags_horizontal=Control.SIZE_SHRINK_BEGIN
			seal.add_theme_stylebox_override("panel",NativeUi.box(Color.TRANSPARENT,Color("8B3F35"),1,0,Vector2(10,3)))
			value.autowrap_mode=TextServer.AUTOWRAP_OFF
			value.add_theme_color_override("font_color",Color("8B3F35"))
			fields.add_child(seal)
			seal.add_child(value)
		else: fields.add_child(value)
	var divider:=HSeparator.new()
	var rule:=StyleBoxLine.new()
	rule.color=Color("B7AA92")
	divider.add_theme_stylebox_override("separator",rule)
	box.add_child(divider)
	var body:=_label("\n".join(document.body),17)
	body.name="InventoryObservation"
	body.autowrap_mode=TextServer.AUTOWRAP_WORD_SMART
	box.add_child(body)
	var issuer:=_label(str(document.footer),14,Color("766B58"))
	issuer.autowrap_mode=TextServer.AUTOWRAP_WORD_SMART
	box.add_child(issuer)

func _show_inventory() -> void:
	var box := _modal_base("物品","notebook")
	modal_panel.set_meta("phone_ui_scope",true)
	var grid:=GridContainer.new()
	grid.name="InventoryGrid"
	grid.columns=2
	grid.size_flags_horizontal=Control.SIZE_EXPAND_FILL
	grid.add_theme_constant_override("h_separation",12)
	grid.add_theme_constant_override("v_separation",12)
	box.add_child(grid)
	var catalog = State.content("items.config.json")
	var metadata: Dictionary = {}
	if catalog is Dictionary: metadata = catalog.get("items",catalog)
	elif catalog is Array:
		for entry in catalog: metadata[str(entry.get("id",""))] = entry
	var count := 0
	for key in State.d.items:
		if not State.d.items[key]: continue
		count += 1
		var item: Dictionary = metadata.get(key,{}) if metadata.get(key,{}) is Dictionary else {}
		var item_id := str(key)
		var label := str(item.get("name",item_id))
		var item_entry: Dictionary = item.duplicate(true)
		item_entry["id"] = item_id
		item_entry["name"] = label
		var item_button=load("res://scripts/ui/inventory_item.gd").new()
		item_button.text=label; item_button.item_id=item_id; item_button.gestures=inventory_gestures; item_button.allow_drag=false
		item_button.custom_minimum_size=Vector2(0,94)
		item_button.size_flags_horizontal=Control.SIZE_EXPAND_FILL
		item_button.autowrap_mode=TextServer.AUTOWRAP_WORD_SMART
		Typography.apply_body(item_button)

		if is_instance_valid(phone_chrome):
			var icon:Control=phone_chrome._make_icon(item_button,item_id,32)
			icon.set_anchors_preset(Control.PRESET_CENTER_TOP)
			icon.position=Vector2(-16,10)
		item_button.selection_requested.connect(func(id: String):
			State.select_item(id)
			for slot: Button in grid.get_children(): _style_inventory_card(slot,str(slot.item_id)==id)
		)
		item_button.inspection_requested.connect(func(_id: String): _inspect_item(item_entry))
		grid.add_child(item_button)
		_style_inventory_card(item_button,str(State.d.native.get("selected_item",""))==item_id)
	if count == 0: box.add_child(_label("口袋里暂时没有物品。"))
	for action in State.get_actions("phone_home"):
		if str(action.id) == "c1_combine" and count >= 2:
			var combine: Dictionary = action
			box.add_child(_button("组合物品",func(): _invoke_action(combine)))

func _style_inventory_card(button: Button, selected: bool) -> void:
	NativeUi.apply_button(button,CampusMaterial.PAPER,CampusMaterial.INK,CampusMaterial.CORAL if selected else CampusMaterial.PAPER_EDGE,0,1,16,Vector2(10,8))
	for mode: String in ["normal","hover","pressed","hover_pressed","disabled"]:
		button.get_theme_stylebox(mode).content_margin_top=48
	load("res://scripts/ui/interaction_chrome.gd").set_selected(button,selected)

func _show_world_journal() -> void:
	# A queued top-row press cannot replace another input owner or a phone page.
	if not world_tasks.is_visible_in_tree() or _inventory_dock_input_blocked(): return
	world.cancel_exploration_gestures()
	_show_journal()

func _show_journal() -> void:
	# Keep the destination promised by the mounted journal across rotation.
	var return_to_world: bool=world_frame.is_visible_in_tree()
	var box := _modal_base("调查记录","selected_journal")
	if return_to_world: modal_previous_focus=weakref(world)
	var current: Dictionary=CanteenObjective.current(State.d)
	if int(State.d.native.chapter)==2:
		current={"detail":str(State.get_view("library_archive").get("guidance",""))}
	var journal:=NativeJournalView.new()
	if modal.has_meta("journal_shared_shell"):journal.phone_builder=modal.get_meta("journal_shared_shell").builder
	if return_to_world: journal.context_texture=world.background
	journal.configure(State.objective(),str(current.get("detail","")),State.d.native.log,return_to_world)
	journal.configure_digits(State.d)
	journal.chapter_map_requested.connect(_show_chapter_map)
	journal.resume_requested.connect(func():
		_close_modal()
		if return_to_world or _is_canteen_defense_entry() or _is_bike_chase_entry():
			# This is an explicit scene return, so persist the same destination as
			# the phone's Return control before admitting the retained activity.
			if str(State.d.get("runtimeMode","phone"))!="rpg":
				State.resume_world_surface()
			_show_world_mobile()
	)
	box.add_child(journal)
	if modal.has_meta("journal_shared_shell"):
		var shared: Dictionary=modal.get_meta("journal_shared_shell")
		var close: Button=shared.close
		close.pressed.disconnect(_close_modal)
		close.pressed.connect(func():journal.resume_requested.emit())
		close.name="JournalResume";close.tooltip_text=journal.return_label;close.accessibility_name=journal.return_label
		journal.resume_button=close
	else:
		# Retain the world return's complete original callback and label.
		var close_button:=modal.find_child("NativeModalClose",true,false) as Button
		var header:=close_button.get_parent()
		header.remove_child(close_button);close_button.queue_free()
		journal.resume_button.reparent(header)
		journal.resume_button.size_flags_horizontal=Control.SIZE_SHRINK_END
		journal.resume_button.size_flags_vertical=Control.SIZE_SHRINK_CENTER
	_layout_modal()
	if not modal.has_meta("journal_shared_shell"):
		journal.call_deferred("focus_control","JournalResume")

func _show_chapter_map() -> void:
	if State.story_input_locked() or is_instance_valid(active_game): return
	var box := _modal_base("章节地图","selected_journal")
	var map := preload("res://scripts/ui/chapter_map_view.gd").new()
	map.setup(State.chapter_map_view())
	map.replay_requested.connect(_start_chapter_map_replay)
	map.return_requested.connect(func(): State.return_from_chapter_replay())
	map.rewrite_requested.connect(_confirm_chapter_map.bind(false))
	map.restore_requested.connect(_confirm_chapter_map.bind(true))
	box.add_child(map)
	box.add_child(_button("返回调查记录",_show_journal))
	_layout_modal()

func _start_chapter_map_replay(id: String) -> void:
	var owner: WeakRef = weakref(modal)
	var destination: Dictionary = State.chapter_map_destination(id)
	if destination.is_empty():
		_feedback("这个节点的回溯存档无法读取。")
		return
	if not await WebContent.ensure_state(destination): return
	if owner.get_ref() == null or owner.get_ref() != modal: return
	if not State.begin_chapter_replay(id): _feedback("无法开启这次回溯，主线进度保留。")

func _confirm_chapter_map(restore: bool) -> void:
	var change: Dictionary = {} if restore else State.chapter_map_rewrite_preview()
	if not restore and change.is_empty(): return
	var box := _modal_base("恢复旧主线？" if restore else "设为主线？","paper")
	if restore:
		box.add_child(_label("将读取改写前的主线，并从那里的进度继续。"))
	else:
		box.add_child(_label("主线将回到「%s」。" % change.destination))
		if not change.lost.is_empty():
			box.add_child(_label("这些节点将回退：" + "、".join(change.lost)))
		box.add_child(_label("改写前的进度仍可恢复。"))
	var cancel := _button("取消" if restore else "继续回溯",_show_chapter_map,Vector2(0,44))
	box.add_child(cancel)
	box.add_child(_button("恢复旧主线" if restore else "设为主线",_apply_chapter_map.bind(restore),Vector2(0,44)))
	cancel.grab_focus.call_deferred()

func _apply_chapter_map(restore: bool) -> void:
	if restore:
		var owner: WeakRef = weakref(modal)
		var destination: Dictionary = State.chapter_map_destination("prior")
		if destination.is_empty() or not await WebContent.ensure_state(destination): return
		if owner.get_ref() == null or owner.get_ref() != modal: return
		if State.restore_chapter_map_prior(): return
	elif State.adopt_chapter_replay():
		return
	_feedback("存档没有改写，请返回章节地图后重试。")

func _form_choice(box:VBoxContainer,options:Array)->Dictionary:
	var labels:=PackedStringArray()
	var values:Array=[]
	var face:=Typography.body_font()
	var needs_wrap:=false
	for option in options:
		var label:=str(option.get("label",option.get("id",""))) if option is Dictionary else str(option)
		labels.append(label)
		values.append(option.get("id",option.get("value")) if option is Dictionary else option)
		needs_wrap=needs_wrap or face.get_string_size(label,HORIZONTAL_ALIGNMENT_LEFT,-1,14).x>300
	if needs_wrap:
		# Authored excerpts need multiline choices and an in-view scroll owner.
		# PopupMenu renders only single lines; keep the values independent of labels.
		var group:=ButtonGroup.new()
		for index:int in labels.size():
			var row:=_button(labels[index],Callable(),Vector2(0,46))
			row.name="FormChoice%d"%index
			row.alignment=HORIZONTAL_ALIGNMENT_LEFT
			row.toggle_mode=true
			row.button_group=group
			row.set_meta("option_index",index)
			box.add_child(row)
			row.button_pressed=index==0
		return {"node":group,"options":values}
	var dropdown:=OptionButton.new()
	dropdown.custom_minimum_size.y=46
	dropdown.fit_to_longest_item=false
	dropdown.clip_text=true
	dropdown.text_overrun_behavior=TextServer.OVERRUN_TRIM_ELLIPSIS
	dropdown.get_popup().add_theme_font_override("font",face)
	dropdown.get_popup().add_theme_font_size_override("font_size",14)
	for label:String in labels:dropdown.add_item(label)
	box.add_child(dropdown)
	return {"node":dropdown,"options":values}

func _show_form(action: Dictionary) -> void:
	var box := _modal_base(str(action.get("label","输入")))
	var fields: Array = action.get("inputs",[{"id":"value","label":action.get("placeholder",""),"type":action.get("input","text"),"options":action.get("options",[])}])
	var editors: Dictionary = {}
	var scroll:=box.get_parent() as ScrollContainer
	scroll.follow_focus=true
	for field in fields:
		var key := str(field.get("id","value"))
		if not str(field.get("label","")).is_empty(): box.add_child(_label(str(field.label),17))
		if field.get("type") == "choice":
			editors[key]=_form_choice(box,field.get("options",[]))
		else:
			var input := LineEdit.new()
			input.custom_minimum_size.y = 46
			input.placeholder_text = str(field.get("placeholder",action.get("placeholder","请输入")))
			input.add_theme_color_override("font_color",INK)
			input.add_theme_color_override("font_placeholder_color",Color("526059"))
			input.add_theme_color_override("caret_color",INK)
			box.add_child(input)
			editors[key] = {"node":input,"type":field.get("type","text")}
	box.add_child(_button("确认",func():
		var result: Dictionary = {}
		for key in editors:
			var editor: Dictionary = editors[key]
			if editor.node is LineEdit:
				result[key]=str(editor.node.text)
				continue
			var index:int=editor.node.selected if editor.node is OptionButton else -1
			if editor.node is ButtonGroup:
				var selected:Button=editor.node.get_pressed_button()
				if is_instance_valid(selected):index=selected.get_meta("option_index",-1)
			result[key]=editor.options[index] if index>=0 and index<editor.options.size() else ""
		_close_modal()
		State.act(str(action.id),result if action.has("inputs") else result.get("value",""))
	))

func _show_file_dialog(saving: bool) -> void:
	if is_instance_valid(web_platform):
		if saving: _feedback("已发起存档下载。" if web_platform.export_save() == OK else "导出失败，进度仍保留。")
		else: web_platform.request_import()
		return
	export_mode=saving
	file_dialog.file_mode=FileDialog.FILE_MODE_SAVE_FILE if saving else FileDialog.FILE_MODE_OPEN_FILE
	if saving: file_dialog.current_file="7-55-native-save.json"
	file_dialog.popup_centered(NativeFileDialogTheme.fit(file_dialog,size))

func _show_settings() -> void:
	# The active minigame owns its input surface, as does the source game host.
	# Phone chrome already blocks this entry; the native F10 shortcut follows
	# the same rule instead of mounting a second input owner over a live run.
	if is_instance_valid(active_game): return
	var box := _modal_base("控制中心","paper",true)
	# Reading a queue must not move a pending Save/Export pointer target. Keep
	# this menu's frame fixed and allocate notices below its scrolling actions.
	# Generic story dialogs retain their content-sized layout and reading order.
	modal_panel.set_meta("fixed_action_layout",true)
	var column: VBoxContainer=modal_panel.get_meta("dialog_column")
	column.move_child(modal_notice_slot,column.get_child_count()-1)
	# Reserve the scrollbar gutter too: a taller notice may create overflow,
	# but must not narrow/recenter a button between pointer press and release.
	var actions_scroll:=box.get_parent() as ScrollContainer
	actions_scroll.vertical_scroll_mode=ScrollContainer.SCROLL_MODE_RESERVE
	_layout_modal()
	if OS.has_feature("web"):
		var player_links:=HBoxContainer.new()
		player_links.add_theme_constant_override("separation",8);box.add_child(player_links)
		var manage_link:=_button("存档",CloudSaves.show_manager)
		manage_link.tooltip_text="存档管理与备份恢复"
		manage_link.name="OpenSaveManager";manage_link.size_flags_horizontal=Control.SIZE_EXPAND_FILL;player_links.add_child(manage_link)
		if CommunityPortal.available():
			var community_link:=_button("共创 ↗",CommunityPortal.open_community)
			community_link.name="OpenCommunity";community_link.size_flags_horizontal=Control.SIZE_EXPAND_FILL;player_links.add_child(community_link)
			var account_link:=_button("账号",CommunityPortal.open_account)
			account_link.tooltip_text="玩家账号 / 登录"
			account_link.name="OpenPlayerAccount";account_link.size_flags_horizontal=Control.SIZE_EXPAND_FILL;player_links.add_child(account_link)
		for link: Button in player_links.get_children():
			NativeUi.apply_button(link,CampusMaterial.PAPER,CampusMaterial.INK,CampusMaterial.PAPER_EDGE,0,1,16,Vector2(8,8))
	if State.mode_switch_unlocked():
		box.add_child(_button(State.mode_label(),func(): State.toggle_mode(); _show_settings()))
	save_progress_button = _button("保存进度", _save_progress)
	save_progress_button.name = "SaveNativeProgress"
	box.add_child(save_progress_button)
	box.add_child(_button("导出存档",func(): _show_file_dialog(true)))
	box.add_child(_button("导入存档",func(): _show_file_dialog(false)))
	if is_instance_valid(web_platform) and web_platform.legacy_save_available():
		box.add_child(_button("导入原网页存档",func():
			var result: Dictionary = web_platform.import_legacy_save()
			if result.get("chapterLocked", false): _show_chapter_import_blocked.call_deferred(str(result.message))
			else: _feedback(str(result.message))))
	box.add_child(_button("重新开始",func():
		var confirm := _modal_base("确认重新开始？")
		modal.find_child("NativeModalClose",true,false).text="取消"
		var warning:=_label("将重置故事进度。此操作不会退出应用。",17)
		warning.name="NativeResetWarning"
		if modal_panel.get_meta("phone_prompt",false):PhoneNotice.style_inline(warning,"warning",17)
		confirm.add_child(warning)
		var reset:=_button("确认重置",func(): _reset_progress(); _close_modal())
		reset.name="NativeResetConfirm"
		if modal_panel.get_meta("phone_prompt",false):NativeUi.apply_button(reset,PhoneNotice.WARNING_PAPER,PhoneNotice.accent_for("提示"),PhoneNotice.INK,0,2,16)
		confirm.add_child(reset)
	))
	box.add_child(_button("全屏 / 窗口",func():
		if OS.has_feature("web"): web_platform.toggle_fullscreen()
		else: DisplayServer.window_set_mode(DisplayServer.WINDOW_MODE_WINDOWED if DisplayServer.window_get_mode() == DisplayServer.WINDOW_MODE_FULLSCREEN else DisplayServer.WINDOW_MODE_FULLSCREEN)
	))
	if State.developer_tools_available(): box.add_child(_button("DEV · 独立场景检查",_show_developer))
	box.add_child(_button("保存画面截图",_capture_after_menu.call_deferred))
	# Settings are choices, not eight simultaneous primary actions.
	for action_button in box.get_children():
		if action_button is Button and action_button != save_progress_button:
			NativeUi.apply_button(action_button,CampusMaterial.PAPER,CampusMaterial.INK,CampusMaterial.PAPER_EDGE,0,1,16,Vector2(12,8))
			action_button.set_meta("tactile_variant","ghost" if action_button.text.begins_with("当前：") or action_button.text in ["全屏 / 窗口","保存画面截图","重新开始"] or action_button.text.begins_with("DEV") else "tertiary")
			if action_button.text=="重新开始":
				action_button.add_theme_color_override("font_color",CampusMaterial.CORAL)
		if action_button is Button and modal_panel.get_meta("phone_prompt",false):
			NativeUi.apply_button(action_button,PhoneNotice.WARNING_PAPER if action_button.text=="重新开始" else PhoneNotice.PAPER,PhoneNotice.accent_for("提示") if action_button.text=="重新开始" else PhoneNotice.INK,PhoneNotice.INK,0,2,16,Vector2(12,8))
	var note_text:="原生 Godot 迁移进行中\n支持原生存档与原版浏览器 v2–35 存档。" if State.developer_tools_available() else "支持保存当前进度，也可导入原浏览器版存档。"
	if OS.has_feature("web") and not CloudSaves.member_id.is_empty(): note_text="账号进度同步到云端，可导出个人备份。"
	elif is_instance_valid(web_platform): note_text += "\n" + web_platform.storage_note()
	var note := _label(note_text,15,Color("6b756c"))
	note.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	box.add_child(note)

func _capture_after_menu() -> void:
	# A GUI release is still traversing the pressed button's ancestors.
	# Defer retiring this menu until dispatch ends, then capture the world.
	_close_modal()
	_capture.call_deferred()

func _save_progress() -> void:
	if OS.has_feature("web") and not CloudSaves.member_id.is_empty():
		_on_web_save_feedback("正在保存…")
		await CloudSaves.save_now()
		_on_web_save_feedback("已保存" if CloudSaves.status_text.begins_with("云端已保存") else CloudSaves.status_text)
	elif is_instance_valid(web_platform): web_platform.request_save()
	else: _feedback("已保存" if State.save_game() else "测试会话不覆盖正式存档")

func _reset_progress() -> void:
	if OS.has_feature("web"): CloudSaves.restart_confirmed()
	else: State.new_game()

func _on_web_save_feedback(message: String) -> void:
	# Keep this receipt beside its own action. Queued story notices or an older
	# save toast cannot imply that the latest browser write is already durable.
	var buttons: Array[Button] = []
	if is_instance_valid(save_progress_button) and save_progress_button.is_inside_tree(): buttons.append(save_progress_button)
	var phone_save := find_child("ControlSaveNow", true, false) as Button
	if is_instance_valid(phone_save): buttons.append(phone_save)
	for button: Button in buttons:
		button.text = "正在保存…" if message == "正在保存…" else "已保存" if message == "已保存" else "保存未完成·重试"
		button.disabled = message == "正在保存…"
	if message not in ["正在保存…", "已保存"]: _feedback(message)

func _show_developer() -> void:
	if not State.developer_tools_available(): return
	var box := _modal_base("DEV · 不写入正式存档")
	box.add_child(_label("正式进度已隔离；检查点使用原版完整状态。",16))
	if ResourceLoader.exists("res://tests/visual_gallery.gd"):
		box.add_child(_button("生成真实页面回归图（不改正式进度）",_run_visual_gallery))
	var checkpoint_select := OptionButton.new()
	checkpoint_select.custom_minimum_size.y = 46
	checkpoint_select.fit_to_longest_item = false
	checkpoint_select.clip_text = true
	checkpoint_select.text_overrun_behavior = TextServer.OVERRUN_TRIM_ELLIPSIS
	var checkpoints: Array = State.developer_checkpoints()
	for checkpoint in checkpoints: checkpoint_select.add_item(str(checkpoint.chapter)+" · "+str(checkpoint.label))
	box.add_child(checkpoint_select)
	box.add_child(_button("载入剧情检查点",func():
		if checkpoint_select.selected >= 0 and checkpoint_select.selected < checkpoints.size():
			State.begin_checkpoint(str(checkpoints[checkpoint_select.selected].id))
			_close_modal()
	))
	box.add_child(_label("只看场景（不补全前置剧情）：",16))
	for entry in [[1,"dorm_hub","宿舍"],[2,"campus_bootstrap","校园"],[2,"library_interior","图书馆"],[3,"canteen_interior","食堂"],[3,"theater_interior","剧场"],[3,"qizhen_lake","启真湖"],[4,"duan_yongping_temporal_maze","教学楼"]]:
		var choice: Array = entry
		box.add_child(_button(str(choice[2]),func(): State.begin_preview(int(choice[0]),str(choice[1])); _close_modal()))
	if State.developer_mode: box.add_child(_button("恢复正式进度",func(): State.restore_formal(); _close_modal()))

func _focus_library_story() -> void:
	# Library dialogue owns root focus. Return it after the view has closed so
	# the next prompted world interaction works without a pointer click.
	if not is_instance_valid(world) or not world_frame.is_visible_in_tree() or str(world.scene_id)!="library_interior": return
	if world._interaction_presentation_blocks() or world._shell_input_blocked(): return
	if State.get_library_story_session()!=null or (is_instance_valid(world_effect) and world_effect.get_meta("blocks_input",false)): return
	world.grab_focus()

func _show_world_mobile() -> void:
	if not _has_world_scene(): return
	world_page_origin_scene=""
	_cancel_surface_gestures()
	mobile_world = true
	_layout()
	_resume_world_activity()
	_focus_world_surface.call_deferred()

func _recovered_replay_eligible() -> bool:
	var recovered: Dictionary=State.d.get("chapterThreeInterlude",{})
	return State.d.get("qizhenLake",{}).get("phase","")=="complete" and recovered.get("phase","")=="replay_ready" and bool(recovered.get("replayUnlocked",false)) and not bool(State.d.get("chapter4",{}).get("prologueSeen",false))

func _resume_recovered_replay() -> void:
	# Admission belongs to the explicit source transition or ordinary startup.
	# Return, resize and refresh never poll this gate or recreate a closed film.
	if not is_inside_tree() or not _recovered_replay_eligible(): return
	if is_instance_valid(active_game) or is_instance_valid(modal) or is_instance_valid(phone_document) or is_instance_valid(world_effect): return
	if State.story_input_locked() or bool(State.d.ui.controlCenterOpen): return
	toast.text=""; toast_time=0; toast.hide()
	State.act("c4_prologue")

func _is_bike_chase_entry() -> bool:
	var chase: Dictionary=State.d.canteenHunt
	return str(State.d.native.scene)=="campus_bootstrap" and bool(chase.active) and str(chase.phase)=="chasing" and bool(chase.bikePaid) and not bool(chase.chaseCompleted)

func _resume_world_activity() -> void:
	if _is_chapter4_closure_entry():
		# Startup and explicit Return share the accepted check-in admission path.
		# Defer past surface layout; the owner check runs before issuing a nonce.
		_resume_chapter4_closure.call_deferred();return
	if _is_chapter4_chase_stair_entry():
		if not is_inside_tree() or not world_frame.is_visible_in_tree():return
		if is_instance_valid(active_game) or is_instance_valid(modal) or is_instance_valid(phone_document) or is_instance_valid(world_effect):return
		if bool(State.d.ui.controlCenterOpen) or State.story_input_locked():return
		State.act("c4_chase_resume");return
	if not _is_bike_chase_entry():
		_resume_canteen_defense(); return
	# RpgGameHost mounts the chase for this persisted phase. Paid chase_ready
	# still uses the existing bike interaction; Exit is never polled/reopened.
	if not is_inside_tree() or not world_frame.is_visible_in_tree(): return
	if is_instance_valid(active_game) or is_instance_valid(modal) or is_instance_valid(phone_document) or is_instance_valid(world_effect): return
	if bool(State.d.ui.controlCenterOpen) or State.story_input_locked(): return
	if is_instance_valid(c3_scene_host) and c3_scene_host.owns_world_contract(): return
	mobile_world=true
	State.act("c3_chase")

func _is_chapter4_closure_entry()->bool:
	var c:Dictionary=State.d.get("chapter4",{})
	return str(State.d.native.scene)=="duan_yongping_temporal_maze" and c.get("phase","")=="exterior_closure" and c.get("floor","")=="A1" and c.get("roomId","")=="a1_exterior" and not c.get("completed",false)

func _resume_chapter4_closure()->void:
	# RpgGameHost owns one closure session after the original door presentation.
	# Do not mint a replacement nonce for repeated delayed/Return callbacks.
	if not is_inside_tree() or not _is_chapter4_closure_entry():return
	if is_instance_valid(active_game) or is_instance_valid(modal) or is_instance_valid(phone_document) or is_instance_valid(world_effect):return
	if State.story_input_locked() or bool(State.d.ui.controlCenterOpen) or capture_busy:return
	if is_instance_valid(file_dialog) and file_dialog.visible:return
	if is_instance_valid(world) and world.capture_mode:return
	_cancel_surface_gestures();mobile_world=true;_layout()
	# The controller retains all sign-in, lamp-priming and saved-answer guards.
	State.act("c4_lamp_start")

func _is_chapter4_chase_stair_entry()->bool:
	var c:Dictionary=State.d.chapter4
	return str(State.d.native.scene)=="duan_yongping_temporal_maze" and c.phase=="final_chase" and c.floor=="A1" and c.chaseStairwellStage=="inside"

func _is_canteen_defense_entry() -> bool:
	return str(State.d.native.scene)=="canteen_interior" and bool(State.d.canteenHunt.active) and str(State.d.canteenHunt.phase)=="exit_blocking"

func _resume_canteen_defense() -> void:
	# Source CanteenInteriorScene starts defense when an exit_blocking scene
	# is entered. Admission belongs to scene entry/explicit Return, never to
	# refresh, resize or a per-frame loop: Exit must remain exited.
	if not is_inside_tree() or not world_frame.is_visible_in_tree(): return
	if not _is_canteen_defense_entry(): return
	if is_instance_valid(active_game) or is_instance_valid(modal) or is_instance_valid(phone_document) or is_instance_valid(world_effect): return
	if bool(State.d.ui.controlCenterOpen) or State.story_input_locked(): return
	if is_instance_valid(c3_scene_host) and c3_scene_host.owns_world_contract(): return
	# Desktop entry also owns a world return after rotation, Exit or victory.
	mobile_world=true
	State.act("c3_defense")

func _play_audio(path: String) -> void:
	if not await _content_ready(): return
	var resolved := State.asset(path)
	if ResourceLoader.exists(resolved):
		voice_player.stop()
		voice_player.stream = load(resolved)
		voice_player.volume_db = linear_to_db(float(State.d.native.settings.volume))
		voice_player.play()

func _open_game(config: Dictionary) -> void:
	if not await _content_ready(): return
	if config.get("type","")=="chase" and config.get("departure",false):
		_open_chase_film("start")
		return
	if config.get("type","")=="chase":
		_queue_chase_scene("ride",config)
		return
	_open_game_now(config)

func _retire_progressive_game(owner: Control) -> void:
	if not is_instance_valid(owner) or owner.get_meta("progressive_session_retired",false): return
	var script: Script = owner.get_script()
	if script == null or script.resource_path not in ["res://scripts/games/progressive_transport.gd","res://scripts/games/theater_shadow_rehearsal.gd","res://scripts/ui/minigame_host.gd"]: return
	var request: Variant = owner.get("config")
	if not request is Dictionary: return
	if request.get("on_success","")=="c3_fishing_result":
		State.cancel_progressive_activity("c3_fishing_cancel",{"session":request.get("session_id")})
		return
	if request.get("kind","") not in ["progressive_transport","theater_shadow_rehearsal"]: return
	var session: Variant = request.get("session",{})
	if not session is Dictionary: return
	owner.set_meta("progressive_session_retired",true)
	owner.dispose_presentation()
	# This retires only this view's exact issued nonce. A replacement may have
	# already issued a fresh nonce; it must survive retirement of its old view.
	State.cancel_progressive_activity(str(request.get("on_cancel","")),{"session":session,"puzzleId":request.get("puzzleId","")})

func _open_flc_entry_activity(config:Dictionary)->void:
	if config.get("kind","")!="future_learning_center" or is_instance_valid(active_game):return
	active_game=load("res://scripts/games/future_learning_center/view.gd").new()
	add_child(active_game)
	var owner:Control=active_game
	owner.cancelled.connect(func():
		if active_game!=owner:return
		owner.dispose_presentation();active_game=null
		if _quit_requested:get_tree().quit();return
		get_tree().change_scene_to_file("res://scenes/entry.tscn")
	)
	owner.leave_requested.connect(func():_request_flc_exit(owner))
	owner.setup(config)
	_layout()

func _wait_flc_save(owner:Control,bridge:Node)->bool:
	if not is_instance_valid(bridge):return false
	bridge.request_save()
	var started:=Time.get_ticks_msec()
	while is_inside_tree() and is_instance_valid(owner) and active_game==owner:
		var receipt:Dictionary=bridge.read_save_persistence()
		if not receipt.get("error","").is_empty():return false
		if not receipt.get("pending",false):
			var digest:=FileAccess.get_sha256(State.SAVE_PATH)
			return not digest.is_empty() and receipt.get("acknowledgedDigest","")==digest
		# Match the existing persistence transport's observation window.
		if Time.get_ticks_msec()-started>=60000:return false
		await get_tree().process_frame
	return false

func _request_flc_exit(owner:Control)->void:
	if active_game!=owner or owner.exit_pending:return
	owner.set_exit_waiting()
	if not owner.floor_view.checkpoint_state():_quit_requested=false;owner.exit_failed();return
	var saved:bool=await _wait_flc_save(owner,web_platform) if OS.has_feature("web") else true
	if not is_instance_valid(owner) or active_game!=owner:return
	if saved:
		get_tree().root.set_meta("flc_exit_receipt",web_platform.read_save_persistence() if OS.has_feature("web") and is_instance_valid(web_platform) else {})
		owner.finish_leave()
	else:_quit_requested=false;owner.exit_failed()

func _open_game_now(config: Dictionary) -> void:
	if config.get("kind","")=="future_learning_center" and OS.has_feature("web"):
		if not await WebContent.ensure_families(["chapter2","flc_activity"],true):return
	if not await _content_ready(): return
	if config.get("on_success","")=="c3_fishing_result":
		var lake := State.lake_module()
		if lake==null or not lake.fishing_session_active(State.d,config.get("session_id")): return
	if flc_entry_mode:
		_open_flc_entry_activity(config)
		return
	# The source opens the real A1 doors before the registered lamp questions.
	# This local visual prelude never changes controller facts or completion proof.
	if config.get("kind","")=="star_lamp_closure" and not config.get("native_exterior_presented",false):
		_cancel_world_effect(); _close_modal(); _show_world_mobile()
		world_effect=load("res://scripts/ui/chapter4_exterior_door.gd").new()
		world.add_child(world_effect)
		world_effect.opened.connect(func():
			var continued: Dictionary=config.duplicate(true)
			continued.native_exterior_presented=true
			_open_game(continued)
		)
		world_effect.setup(_read_runtime_state,world.world_to_view)
		return
	_cancel_world_effect()
	_close_modal()
	if is_instance_valid(active_game):
		_retire_progressive_game(active_game)
		if active_game.has_method("dispose_presentation"):active_game.dispose_presentation()
		active_game.queue_free()
	var path := str(config.get("script","res://scripts/ui/minigame_host.gd"))
	if config.get("kind","") == "progressive_transport":
		path = "res://scripts/games/progressive_transport.gd"
	elif config.get("kind","") == "theater_shadow_rehearsal":
		path = "res://scripts/games/theater_shadow_rehearsal.gd"
	if not ResourceLoader.exists(path):
		_feedback("该原生小游戏尚未接入，剧情未前进。")
		return
	active_game = load(path).new()
	active_game.z_index = 100
	if is_instance_valid(phone_chrome): phone_chrome.set_input_blocked(true)
	var game_size = config.get("viewport",[960,540])
	game_viewport = Vector2(float(game_size[0]),float(game_size[1]))
	active_game.custom_minimum_size = game_viewport
	active_game.size = game_viewport
	add_child(active_game)
	var owned_game: Control=active_game
	if path=="res://scripts/games/future_learning_center/view.gd":
		owned_game.leave_requested.connect(func():_request_flc_exit(owned_game))
	var finish := func(result: Dictionary):
		if not is_instance_valid(owned_game) or active_game!=owned_game:return
		var callback := str(config.get("on_success",config.get("callback","")))
		if config.get("type","")=="chase" and callback=="c3_chase_result":
			_finish_chase_owner(owned_game,result)
			return
		# Tiyi retains its finished track while the existing chapter authority
		# validates the unchanged ten-fix proof. Return only closes this view.
		if path == "res://scripts/games/virtual_run.gd" and is_instance_valid(active_game) and active_game.has_method("resolve"):
			var submitted_game: Control = active_game
			if not callback.is_empty(): State.act(callback,result)
			if is_instance_valid(submitted_game) and active_game == submitted_game:
				submitted_game.resolve(bool(State.d.actOne.exerciseStarted))
			_layout()
			return
		var node := active_game
		var stair_handoff:Dictionary=owned_game.source_stair_handoff() if config.get("kind","")=="chase_stairwell" and owned_game.has_method("source_stair_handoff") else {}
		active_game = null
		if is_instance_valid(node): node.queue_free()
		var accepted:Dictionary=State.act(callback,result) if not callback.is_empty() else {}
		if callback=="c4_chase_done" and accepted.get("accepted",false) and not stair_handoff.is_empty():world.accept_stair_handoff(stair_handoff)
		_layout()
		# The callback chooses the destination. Recheck its visible surface and
		# current input owner after the activity controls leave the tree.
		_focus_world_surface.call_deferred()
	if active_game.has_signal("finished"): active_game.connect("finished",finish)
	elif active_game.has_signal("completed"): active_game.connect("completed",finish)
	if active_game.has_signal("cancelled"):
		active_game.connect("cancelled",func():
			if not is_instance_valid(owned_game) or active_game!=owned_game:return
			# A world exercise owns a controller-issued nonce. Retire it before
			# releasing its view; cancellation grants no progress or save receipt.
			_retire_progressive_game(owned_game)
			if owned_game.has_method("dispose_presentation"):owned_game.dispose_presentation()
			if is_instance_valid(active_game): active_game.queue_free()
			active_game = null
			_layout()
			if config.get("type","")=="chase":_focus_chase_world.call_deferred()
			else:_focus_world_surface.call_deferred()
		)
	if active_game.has_signal("attempt_submitted"):
		var submitted_game: Control=active_game
		active_game.connect("attempt_submitted",func(proof: Dictionary):
			var before_round: int=int(State.d.theaterHunt.spotlightRound)
			State.act(str(config.get("on_attempt","")),proof)
			if is_instance_valid(submitted_game): submitted_game.resolve(int(State.d.theaterHunt.spotlightRound)>before_round,State.d.theaterHunt.phase=="reversal")
		)
	if active_game.has_signal("presentation_requested"):
		active_game.connect("presentation_requested",_game_presentation)
	if config.get("kind","")=="chase_stairwell":
		if active_game.has_signal("progress_requested"):
			active_game.connect("progress_requested",func(proof:Dictionary):
				if not is_instance_valid(owned_game) or active_game!=owned_game:return
				if proof.get("session","")!=config.get("session","missing"):return
				var result:Dictionary=State.act(str(config.get("on_progress","c4_chase_landing")),proof)
				if is_instance_valid(owned_game) and active_game==owned_game:owned_game.resolve_progress(result)
			)
		if active_game.has_signal("attempt_failed"):
			active_game.connect("attempt_failed",func(proof:Dictionary):
				if not is_instance_valid(owned_game) or active_game!=owned_game:return
				if proof.get("session","")!=config.get("session","missing"):return
				active_game=null;owned_game.queue_free()
				State.act(str(config.get("on_failure","c4_chase_failed")),proof)
				_layout();_focus_world_surface.call_deferred()
			)
	if active_game.has_method("configure_canteen_scene"):
		active_game.configure_canteen_scene(world.native_canteen,world.chapter3_layers,world.player,world.camera,world.zoom)
	if active_game.has_method("setup"): active_game.setup(config)
	elif active_game.has_method("start"):
		var start_config:Dictionary=config
		if config.get("type","")=="interception":
			start_config=config.duplicate(true)
			start_config["reduced_motion"]=bool(State.d.native.settings.get("reduced_motion",false))
		active_game.start(start_config)
	if _activity_owns_scene(): mobile_world=true
	_layout()

## The accepted replay is saved before an optional arrival film. The film has
## no domain callback, so skipping, cancelling or reloading cannot grant twice.
func _finish_chase_owner(owner: Control,proof: Dictionary) -> void:
	if not is_instance_valid(owner) or active_game!=owner or owner.get_meta("proof_submitted",false):return
	owner.set_meta("proof_submitted",true)
	owner.set_process(false);owner.set_process_input(false)
	if owner.has_method("dispose_presentation"):owner.dispose_presentation()
	var accepted: Dictionary=State.act("c3_chase_result",proof)
	if accepted.get("chase_arrival",false):
		# The accepted result remains in the journal. The film owns its visible
		# caption, so the same success message must not cover it a second time.
		notice_queue.discard(str(accepted.get("message","")))
		toast.text="";toast_time=0;toast.hide();_layout_toast()
	# Release the entire ride viewport before allocating the ending world.
	await get_tree().process_frame
	if not is_instance_valid(owner) or active_game!=owner:return
	active_game=null;owner.queue_free()
	if accepted.get("chase_arrival",false) and State.d.canteenHunt.chaseCompleted and State.d.canteenHunt.phase=="theater_reached":
		_open_chase_film("finish")
	else:_layout()

func _open_chase_film(stage: String) -> void:
	_queue_chase_scene(stage,{})

func _queue_chase_scene(stage: String,config: Dictionary) -> void:
	_cancel_world_effect();_close_modal()
	if is_instance_valid(active_game):
		_retire_progressive_game(active_game)
		if active_game.has_method("dispose_presentation"):active_game.dispose_presentation()
		active_game.queue_free()
	var loading: Control=load("res://scripts/presentation/chase_loading.gd").new()
	active_game=loading;loading.z_index=120;mobile_world=true
	var admitted: Array[Control]=[null]
	add_child(loading)
	loading.cancelled.connect(func():
		if active_game!=loading and active_game!=admitted[0]:return
		if stage=="ride":_game_presentation("native_activity_closed",{"prefixes":["native_chase_","canteen_chase_"]})
		if is_instance_valid(admitted[0]):
			if admitted[0].has_method("dispose_presentation"):admitted[0].dispose_presentation()
			admitted[0].queue_free()
		active_game=null;loading.queue_free();_layout();_focus_chase_world.call_deferred())
	_layout()
	# Draw the acknowledgement before synchronous resource creation. The
	# captured owner also prevents Exit or replacement from reopening a scene.
	await get_tree().process_frame
	await get_tree().process_frame
	if not is_instance_valid(loading) or active_game!=loading:return
	active_game=null
	if stage=="ride":_open_game_now(config)
	else:_open_chase_film_now(stage)
	admitted[0]=active_game
	if not is_instance_valid(admitted[0]):loading.queue_free();return
	# Keep the acknowledgement as the input owner through the first loaded
	# frame. Clicks queued during synchronous allocation must reach Return,
	# never the newly revealed Start button at a similar screen position.
	admitted[0].process_mode=Node.PROCESS_MODE_DISABLED
	loading.grab_focus()
	await get_tree().process_frame
	await get_tree().process_frame
	if not is_instance_valid(loading):return
	loading.queue_free()
	if is_instance_valid(admitted[0]) and active_game==admitted[0]:
		admitted[0].process_mode=Node.PROCESS_MODE_INHERIT
		if admitted[0].focus_mode!=Control.FOCUS_NONE:admitted[0].grab_focus()
		else:get_viewport().gui_release_focus()

func _open_chase_film_now(stage: String) -> void:
	_cancel_world_effect();_close_modal()
	if is_instance_valid(active_game):
		_retire_progressive_game(active_game)
		if active_game.has_method("dispose_presentation"):active_game.dispose_presentation()
		active_game.queue_free()
	var presenter: Control=load("res://scripts/presentation/chase_transition_3d_presenter.gd").new()
	active_game=presenter;presenter.z_index=100
	game_viewport=Vector2(960,540);mobile_world=true
	add_child(presenter)
	presenter.completed.connect(func(completed_stage: String,_skipped: bool):
		if active_game!=presenter or completed_stage!=stage:return
		if stage=="start":_continue_chase_departure(presenter)
		else:_close_chase_film(presenter))
	presenter.cancelled.connect(func(_cancelled_stage: String):_close_chase_film(presenter))
	_layout()
	presenter.play(stage,false,bool(State.d.native.settings.get("reduced_motion",false)))

func _close_chase_film(owner: Control) -> void:
	if not is_instance_valid(owner) or active_game!=owner:return
	owner.dispose();active_game=null;owner.queue_free();mobile_world=true;_layout()
	_focus_chase_world.call_deferred()

func _focus_chase_world() -> void:
	if not is_instance_valid(world) or not world_frame.is_visible_in_tree():return
	if world._shell_input_blocked() or world._interaction_presentation_blocks():return
	# Root phone buttons and the world SubViewport have separate focus owners.
	get_viewport().gui_release_focus()
	world.grab_focus()

func _continue_chase_departure(owner: Control) -> void:
	if not is_instance_valid(owner) or active_game!=owner:return
	owner.dispose()
	# No overlapping transition and ride worlds; stale callbacks cannot reopen.
	owner.release_render_world()
	await get_tree().process_frame
	if not is_instance_valid(owner) or active_game!=owner:return
	active_game=null;owner.queue_free()
	if State.d.canteenHunt.phase=="chase_ready" and State.d.canteenHunt.bikePaid and not State.d.canteenHunt.chaseCompleted:
		State.act("c3_chase_departed")
	_layout()

func _open_narrative(config: Dictionary) -> void:
	if not await _content_ready(): return
	var box := _modal_base(str(config.get("title","7:55")),"selected_dialogue")
	var label := _label(str(config.get("text",config.get("body",""))),20)
	label.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	if _feedback_world_active(): DialogueLayout.apply_role(label,"body",WorldOverlay.BODY_PX)
	else: SelectedUi.apply_label(label,"dialogue","body")
	box.add_child(label)
	var advance:=_button("继续",func(): _close_modal(); State.act(str(config.get("on_complete","")),{"acknowledged":true}))
	SelectedUi.apply_button(advance,"dialogue")
	box.add_child(advance)

func _on_file_selected(path: String) -> void:
	if export_mode: _feedback("已导出存档" if State.export_save(path) == OK else "导出失败，进度仍保留。")
	else: _feedback(str(State.import_save(path).message))

func _show_chapter_import_blocked(message: String) -> void:
	var box := _modal_base("此存档暂不能载入")
	var label := _label(message + "\n当前进度与原存档已保留。")
	label.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	box.add_child(label)
	box.add_child(_button("返回游戏",func(): _close_modal()))

func _feedback_world_active() -> bool:
	return is_instance_valid(world) and is_instance_valid(world_frame) and world_frame.is_visible_in_tree() and not str(State.d.native.scene).is_empty() and not is_instance_valid(active_game)

func _notice_origin() -> String:
	return "world" if _feedback_world_active() else "phone"

func _story_caption_on_surface() -> bool:
	return story_caption_time>0 and story_caption_origin==_notice_origin()

func _virtual_run_owns_feedback(message: String) -> bool:
	if not is_instance_valid(active_game) or not active_game.has_method("owns_result_feedback"): return false
	if str(active_game.get_script().resource_path) != "res://scripts/games/virtual_run.gd": return false
	return active_game.owns_result_feedback(message)

func _dispatch_c3_device_action(action:String,value:Variant=null)->Dictionary:
	# State emits feedback synchronously before changed/close callbacks. Keep
	# this context through those callbacks, even if the device dismisses itself.
	c3_device_action_depth+=1
	var result:Dictionary=State.act(action,value)
	c3_device_action_depth-=1
	return result

func _c3_device_feedback(message:String)->void:
	if not _show_local_world_feedback(message):_feedback(message)

func _issued_swan_catch_feedback(message:String)->bool:
	if not _feedback_world_active() or world.scene_id!="qizhen_lake":return false
	if str(State.last_result.get("message",""))!=message:return false
	for cue:Dictionary in State.last_result.get("presentation",[]):
		if str(cue.get("cueId",""))=="qizhen_chase_failed" and str(cue.get("payload",{}).get("reason",""))=="swan_caught":return true
	return false

func _local_feedback_reading_taken()->bool:
	if State.story_input_locked() or _story_caption_on_surface() or is_instance_valid(active_game):return true
	if is_instance_valid(world_effect) and world_effect.get_meta("blocks_input",false):return true
	if is_instance_valid(library_story_host) and library_story_host.current!=null:return true
	if is_instance_valid(c3_scene_host) and c3_scene_host.owns_world_contract():return true
	return is_instance_valid(c3_narrative_host) and is_instance_valid(c3_narrative_host.view) and c3_narrative_host.view.is_visible_in_tree()

func _retire_local_feedback_on_takeover()->void:
	if local_feedback_revision<0 or not is_instance_valid(world):return
	var owned:bool=world.subtitle_revision==local_feedback_revision and world.subtitle==local_feedback_text
	if owned and not _local_feedback_reading_taken():return
	if owned:
		world.subtitle="";world.subtitle_left=0;world.queue_redraw()
	# Replacement/expiry belongs to its new owner, even with identical text.
	local_feedback_revision=-1;local_feedback_text=""

func _show_local_world_feedback(message:String)->bool:
	if not _feedback_world_active() or _local_feedback_reading_taken():return false
	_sync_notice_remaining();_hide_notice_surface()
	# World retains the existing actual display clock and issued lake-catch
	# duration. A local action pauses the FIFO without spending unread time.
	world._receive_feedback(message);world.queue_redraw()
	local_feedback_revision=world.subtitle_revision;local_feedback_text=message
	if is_instance_valid(c3_device_panel):c3_device_panel.set_feedback(message)
	return true

func _feedback(message: String,tone: String="system",duration_override:float=-1) -> void:
	if checkin_feedback_depth>0 and str(State.d.native.page)=="checkin" and phone_builder!=null and phone_builder.checkin_page.owns_feedback(message):return
	if str(State.d.native.page) == "bonsai" and message in ["盆栽好像有点想开花。", "开花了？！"] and is_instance_valid(page_body) and page_body.find_child("BonsaiStatus", true, false) != null: return
	if is_instance_valid(modal) and modal.has_method("owns_feedback") and modal.owns_feedback(): return
	if _room302_studio_active():modal.set_feedback(message);return
	if _virtual_run_owns_feedback(message) or _scene_owns_feedback(message):return
	if (c3_device_action_depth>0 or _issued_swan_catch_feedback(message)) and _show_local_world_feedback(message):return
	if message.strip_edges().is_empty():return
	# Control Center uses its own builder/root. Both local surfaces participate
	# in the same latest interaction order as the main transient lane.
	for local_root:Control in [page_body,control_center]:
		var local_notice:=local_root.find_child("SourceToast",true,false) if is_instance_valid(local_root) else null
		if is_instance_valid(local_notice) and local_notice.get_meta("phone_local_notice",false) and local_notice.has_method("dismiss"):
			local_notice.dismiss()
	_sync_notice_remaining();_hide_notice_surface()
	var duration:float=duration_override if duration_override>=0 else clampf(1.6+message.length()*.12,2.4,6.5)
	notice_queue.enqueue(message,str(PhoneNotice.SPEAKERS.get(tone,"系统")),duration,duration_override>=0,_notice_origin())
	_layout_toast()

func _on_audio_subtitle(text:String,surface:String,duration_ms:float,tone:String) -> void:
	if surface!="toast":return
	var metadata:Dictionary=audio_director.last_subtitle if audio_director.last_subtitle.get("text","")==text else {}
	if metadata.get("repeatsFeedback",false):return
	if is_instance_valid(active_game) and active_game.has_method("owns_pickup_subtitle") and active_game.owns_pickup_subtitle(text):return
	if _virtual_run_owns_feedback(text) or _scene_owns_feedback(text):return
	if is_instance_valid(modal) and modal.has_method("owns_feedback") and modal.owns_feedback():return
	if _room302_studio_active():modal.set_feedback(text);return
	if metadata.get("presentationRole","")=="dialogue":
		_show_story_caption(text,tone,duration_ms/1000.0,str(metadata.get("speaker","")))
	else:_feedback(text,tone,maxf(.1,duration_ms/1000.0))

func _sync_selected_world_overlay() -> void:
	if not is_instance_valid(world) or not is_instance_valid(world_view): return
	var screen_rect: Rect2 = world_view.get_global_rect()
	var local_rect := get_global_transform().affine_inverse() * screen_rect
	world.sync_selected_overlay_native(self,local_rect)
	# Transparent reading surfaces own attention, not a new camera/layout.
	# Preserve visibility-derived world bounds and existing modal input blocking.
	var reading: bool = is_instance_valid(modal_panel) and modal_panel.has_meta("selected_surface")
	for chrome: Control in [mobile_back,world_tasks,world_mode,inventory_handle,inventory_dock]:
		if is_instance_valid(chrome): chrome.modulate.a=0.0 if reading else 1.0

func _notification(what: int) -> void:
	if what in [NOTIFICATION_PAUSED, NOTIFICATION_UNPAUSED, NOTIFICATION_APPLICATION_PAUSED, NOTIFICATION_APPLICATION_RESUMED] and is_node_ready() and not flc_entry_mode:
		var entry := State.get_phone_entry_session()
		if entry != null: entry.reset_tiyi_download_clock()

func _process(delta: float) -> void:
	if flc_entry_mode:return
	_sync_selected_world_overlay()
	if is_instance_valid(world) and world.chapter4_layers != null:
		var archive: RefCounted=world.chapter4_layers.archive_motion
		if archive.stage=="handoff" and (not archive.matches(State.d) or is_instance_valid(modal) or is_instance_valid(active_game) or is_instance_valid(phone_document) or not world_frame.is_visible_in_tree()): archive.cancel()
	_validate_library_reveal()
	if not _room302_studio_active() and compact_world_contract!=(mobile_world and _uses_compact_layout() and not _authored_world_contract()): _layout()
	_sync_inventory_dock_input()
	if is_instance_valid(c3_device_panel) and is_instance_valid(world):
		c3_device_panel.set_feedback(world.subtitle if world.subtitle_left>0 else "")
	for cue: String in State.advance_phone_entry(delta*1000, Time.get_ticks_usec()): _play_presentation_cue(cue)
	_advance_notices(delta)
	if _screenshot_requested and Engine.get_process_frames() > 90:
		_screenshot_requested = false
		_capture.call_deferred()

func _capture() -> void:
	await RenderingServer.frame_post_draw
	if DisplayServer.get_name() != "headless":
		if is_instance_valid(web_platform):
			web_platform.download_picture(get_viewport().get_texture().get_image())
			return
		var capture_path := "user://screenshot.png"
		if FileAccess.file_exists("res://project.godot"):
			DirAccess.make_dir_recursive_absolute(ProjectSettings.globalize_path("res://.screenshots"))
			capture_path = "res://.screenshots/"+str(State.d.native.page)+"-"+str(Time.get_ticks_msec())+".png"
		get_viewport().get_texture().get_image().save_png(capture_path)
		print("Screenshot: ",ProjectSettings.globalize_path(capture_path))

func _unhandled_key_input(event: InputEvent) -> void:
	if flc_entry_mode:return
	if not is_visible_in_tree(): return
	if event is InputEventKey and event.pressed and not event.echo:
		if is_instance_valid(modal):
			if event.keycode == KEY_F12: _capture.call_deferred()
			return
		if event.keycode==KEY_ESCAPE and not pending_library_reveal.is_empty():
			_cancel_library_reveal()
			_focus_world_surface()
			get_viewport().set_input_as_handled()
			return
		var focused := get_viewport().gui_get_focus_owner()
		if event.keycode==KEY_ESCAPE and mobile_world and compact_inventory_open and not _inventory_dock_input_blocked() and not get_viewport().gui_is_dragging():
			_toggle_world_inventory()
			get_viewport().set_input_as_handled()
			return
		if event.keycode == KEY_P and not event.ctrl_pressed and not event.alt_pressed and not event.meta_pressed and not (focused is LineEdit or focused is TextEdit):
			if mobile_world: _show_phone_surface()
			else: _return_from_phone()
			get_viewport().set_input_as_handled()
			return
		if event.keycode == KEY_ESCAPE and not mobile_world and phone.visible:
			_back_from_phone()
			get_viewport().set_input_as_handled()
			return
		if event.keycode == KEY_F10: _show_settings()
		if event.keycode == KEY_F12: _capture.call_deferred()
		if State.developer_tools_available():
			if event.keycode == KEY_D and event.ctrl_pressed and event.shift_pressed: _show_developer()
			if event.keycode == KEY_G and event.ctrl_pressed and event.shift_pressed: _run_visual_gallery()

func _library_stamp_presentation_active() -> bool:
	# Only a live, visible local presentation may defer the proof dialogue.
	# Phone/scene exit, capture mode, disabled processing or state replacement
	# releases the wait; the controller retains its ordinary story authority.
	return is_instance_valid(world) and is_instance_valid(world_frame) and world_frame.is_visible_in_tree() and world.is_visible_in_tree() and world.is_processing() and world.can_process() and not world.capture_mode and world.scene_id=="library_interior" and world.library_layers!=null and world.library_layers.stamp_animation_active(State.d)

func _read_runtime_state() -> Dictionary:
	var snapshot: Dictionary = State.d.duplicate(true)
	snapshot.native["host"] = {"phone_modal_open":is_instance_valid(modal) or is_instance_valid(phone_document) or bool(State.d.ui.controlCenterOpen),"minigame_open":is_instance_valid(active_game),"focused":get_window().has_focus(),"world_visible":is_instance_valid(world) and world_frame.is_visible_in_tree(),"world_scene":str(world.scene_id) if is_instance_valid(world) else "","world_display_scale":world_frame.scale.x if is_instance_valid(world_frame) else 1.0,"library_stamp_active":_library_stamp_presentation_active()}
	return snapshot

func _uses_later_phone_builder(page: String) -> bool:
	return page in ["c3_journal","c3_journal_camera","c3_ticket_post","c35_recovery","c35_journal","c35_photos","c35_voice","c35_official","c35_messages","c35_network"] or (page=="photos" and State.d.qizhenLake.phase=="complete" and not State.d.chapterThreeInterlude.completed)

func _story_host_active(host: Control, needed: bool) -> void:
	if not is_instance_valid(host): return
	# Keep an already-used host for returns, but stop its state snapshots and
	# frame polling outside its owning content. Reset/import cannot leave a
	# hidden old dialogue, paper tail or camera owner processing in Chapter 1.
	if host.has_meta("content_scope_active") and bool(host.get_meta("content_scope_active"))==needed: return
	if not needed: host.reset()
	host.set_meta("content_scope_active",needed)
	host.set_process(needed)

func _sync_story_hosts() -> void:
	# Call only after _content_ready (or Main's initial Web admission). The
	# controller's opening session can belong to Chapter 2 at seat 022; checking
	# chapter >= 3 would strand the real Library -> Canteen handoff.
	if State.d.is_empty() or not is_instance_valid(world): return
	var scene: String=str(State.d.native.get("scene",""))
	if chapter4_time_feedback == null and scene=="duan_yongping_temporal_maze":
		chapter4_time_feedback=load("res://scripts/presentation/chapter4_time_feedback.gd").new()
		add_child(chapter4_time_feedback)
		chapter4_time_feedback.setup(world,world_view,phone,func() -> Dictionary: return State.d,func() -> Dictionary: return {"game":active_game,"modal":modal,"document":phone_document,"control":State.d.ui.controlCenterOpen})
		State.action_completed.connect(chapter4_time_feedback.observe)
		State.story_reset.connect(chapter4_time_feedback.reset)
	var needs_library: bool=int(State.d.native.chapter)==2 and str(State.d.ui.libraryFinalsPhase)!="idle"
	var needs_scene: bool=scene=="canteen_interior" or State.get_scene_session()!=null
	var needs_narrative: bool=scene in ["canteen_interior","theater_interior","campus_qizhen_loop"] or State.get_c3_narrative_session()!=null
	if needs_narrative and ResourceLoader.exists(C3_NARRATIVE_HOST_SCRIPT) and c3_narrative_host==null:
		c3_narrative_host=load(C3_NARRATIVE_HOST_SCRIPT).new(); add_child(c3_narrative_host)
		c3_narrative_host.cinematic_started.connect(_layout)
		c3_narrative_host.setup(world,func() -> Dictionary: return State.d,State.get_c3_narrative_session,State.act,_game_presentation,_read_runtime_state)
		if c3_narrative_host.has_signal("inspect_requested"): c3_narrative_host.inspect_requested.connect(_inspect_item_by_id)
	if needs_library and ResourceLoader.exists(LIBRARY_STORY_HOST_SCRIPT) and library_story_host==null:
		library_story_host=load(LIBRARY_STORY_HOST_SCRIPT).new(); add_child(library_story_host)
		library_story_host.setup(func() -> Dictionary: return State.d,State.get_library_story_session,State.act,_game_presentation,_read_runtime_state)
	if needs_scene and ResourceLoader.exists(C3_SCENE_HOST_SCRIPT) and c3_scene_host == null:
		c3_scene_host=load(C3_SCENE_HOST_SCRIPT).new()
		add_child(c3_scene_host)
		c3_scene_host.cinematic_started.connect(_layout)
		c3_scene_host.setup(world,func() -> Dictionary: return State.d,State.get_scene_session,State.act,_game_presentation,_read_runtime_state)
		c3_scene_host.opening.visibility_changed.connect(_layout)
	_story_host_active(library_story_host,needs_library)
	_story_host_active(c3_scene_host,needs_scene)
	_story_host_active(c3_narrative_host,needs_narrative)

func _setup_runtime_hosts() -> void:
	_sync_story_hosts()
	if ResourceLoader.exists("res://scripts/media/audio_director.gd") and audio_director == null:
		audio_director = load("res://scripts/media/audio_director.gd").new()
		add_child(audio_director)
		audio_director.external_cue_prefixes = ["chapter35_voice_audition_"]
		audio_director.setup(_read_runtime_state)
		State.action_completed.connect(_update_audio_after_content)
		audio_director.subtitle_timed.connect(_on_audio_subtitle)

		audio_director.visual_requested.connect(_presentation_visual)
		audio_director.inspect_requested.connect(_inspect_item_by_id)
		State.feedback.connect(func(message: String): audio_director.feedback(message,true))
	if ResourceLoader.exists("res://scripts/media/c3_media_host.gd") and media_host == null:
		media_host = load("res://scripts/media/c3_media_host.gd").new()
		add_child(media_host)
		media_host.setup(_read_runtime_state)
		media_host.event.connect(func(action: String,value: Variant): State.act(action,value))
	if ResourceLoader.exists("res://scripts/media/c3_battery_prank.gd") and battery_prank == null:
		battery_prank = load("res://scripts/media/c3_battery_prank.gd").new()
		add_child(battery_prank)
		battery_prank.setup(_read_runtime_state)
		battery_prank.set_anchors_preset(Control.PRESET_TOP_LEFT)

func _update_audio_after_content(action: String, previous: Dictionary, next: Dictionary, result: Dictionary) -> void:
	if not await _content_ready(): return
	if is_instance_valid(audio_director): audio_director.update_state(action, previous, next, result)

func _apply_media(config: Dictionary) -> void:
	if not await _content_ready(): return
	_setup_runtime_hosts()
	if is_instance_valid(media_host): media_host.apply(config)
	else: _feedback("音频播放组件尚未就绪，进度没有改变。")

func _cancel_world_effect() -> void:
	if is_instance_valid(world_effect) and world_effect.has_method("cancel"): world_effect.cancel()

func _theater_departure_active() -> bool:
	return is_instance_valid(world_effect) and world_effect.get_script().resource_path=="res://scripts/presentation/theater_departure.gd"

func _begin_theater_departure() -> bool:
	if not is_instance_valid(world) or world.scene_id!="theater_interior" or str(State.d.theaterHunt.phase)!="complete": return false
	if is_instance_valid(active_game) or is_instance_valid(world_effect) or State.story_input_locked(): return false
	var effect: Control=load("res://scripts/presentation/theater_departure.gd").new()
	world_effect=effect
	world.add_child(effect)
	effect.completed.connect(func():
		if not is_instance_valid(effect) or world_effect!=effect:return
		world_effect=null
		effect.cancel()
		State.act("c3_target:theater_exit")
		_layout();_focus_world_surface.call_deferred()
	)
	effect.cancelled.connect(func(_reason: String):
		if world_effect==effect:
			world_effect=null
			_layout();_focus_world_surface.call_deferred()
	)
	if not effect.setup(world,func() -> Dictionary: return State.d):
		if world_effect==effect: world_effect=null
		effect.cancel("unavailable")
		return false
	_layout()
	return true

func _open_world_effect(config: Dictionary) -> void:
	if not await _content_ready(): return
	_cancel_world_effect()
	if not world or not ResourceLoader.exists(str(config.get("script",""))): return
	world.refresh_world()
	world_effect = load(str(config.script)).new()
	# Assembly can originate in either inventory surface. Its read-only close-up
	# belongs to the shell and must not switch the player's scene or phone page.
	if config.get("kind","")=="lake_rod_assembly": add_child(world_effect)
	else: world.add_child(world_effect)
	world_effect.set_meta("blocks_input",bool(config.get("blocks_input",false)))
	var setup := config.duplicate()
	setup["read_state"] = _read_runtime_state
	setup["read_owner"] = func() -> Dictionary: return State.d
	setup["world"] = world
	setup["project_position"] = world.world_to_view
	world_effect.event.connect(func(action: String,value: Variant): State.act(action,value))
	var effect_owner:Control=world_effect
	world_effect.tree_exited.connect(func():
		if world_effect==effect_owner:_focus_world_surface.call_deferred()
	)
	world_effect.setup(setup)
	# Accepted elevator travel can originate on its phone record page. Its
	# existing world effect must own the visible surface before its first frame.
	var elevator_request: bool = config.get("script","")=="res://scripts/ui/chapter4_world_handoff.gd" and config.get("kind","")=="elevator_ride" and config.get("blocks_input",false)
	if elevator_request and State.d.native.scene=="duan_yongping_temporal_maze" and config.get("phase","")==State.d.chapter4.phase and config.get("fromFloor","")==State.d.chapter4.floor:
		_show_world_mobile()

func _capture_world(config: Dictionary) -> void:
	var session = config.get("session")
	if session == null: return
	if capture_busy or DisplayServer.get_name() == "headless" or not is_instance_valid(world) or world.scene_id != str(config.get("scene","qizhen_lake")):
		if session.has_method("fail_from_host"): session.fail_from_host("当前没有可拍摄的现场画面。")
		State.act(str(config.get("on_cancel","c3_journal_capture_cancel")),session)
		return
	capture_busy = true
	_cancel_world_effect()
	world.capture_mode = true
	world.queue_redraw()
	await RenderingServer.frame_post_draw
	var path := ""
	var metadata: Dictionary = {}
	var photograph := world_viewport.get_texture().get_image()
	if not photograph.is_empty():
		# Journal images keep their portable size independently of the display.
		var photo_size := Vector2i(world.size)
		if photograph.get_size()!=photo_size:
			photograph.resize(photo_size.x,photo_size.y,Image.INTERPOLATE_LANCZOS)
		var folder: String=State.ProfileStorage.journal_folder()
		DirAccess.make_dir_recursive_absolute(ProjectSettings.globalize_path(folder))
		path = folder+str(Time.get_ticks_usec())+".png"
		if photograph.save_png(path) != OK: path = ""
		metadata = {"source":"world_viewport_crop","width":photograph.get_width(),"height":photograph.get_height(),"scene":str(world.scene_id),"zone":str(State.d.qizhenLake.zone),"player":State.d.native.player.duplicate(true),"camera":{"x":world.camera.x,"y":world.camera.y,"zoom":world.zoom},"speed":float(world.kayak.speed) if world.kayak else 0.0,"roll":float(world.kayak.roll) if world.kayak else 0.0,"heading":float(world.kayak.heading) if world.kayak else 0.0,"capturedAtSeconds":int(floor(Time.get_ticks_msec()/1000.0))}
	world.capture_mode = false
	world.queue_redraw()
	capture_busy = false
	if path.is_empty():
		if session.has_method("fail_from_host"): session.fail_from_host("画面读取失败，请回到现场重试。")
		State.act(str(config.get("on_cancel","c3_journal_capture_cancel")),session)
		return
	session.receive_capture(path,metadata)
	State.act(str(config.get("on_success","c3_journal_capture_result")),session)

func _reset_runtime_presentations() -> void:
	compact_inventory_open=false
	world_bag_scene=""
	if is_instance_valid(phone_chrome): phone_chrome.finish_task_intro()
	if is_instance_valid(battery_prank): battery_prank.reset()
	_clear_notice_presentations()
	if is_instance_valid(phone_object_pickup): phone_object_pickup.reset("story-reset")
	_cancel_library_reveal()
	photo_brightness_session.reset()
	world_page_origin_scene=""
	_restore_shell_surface()
	if is_instance_valid(world):
		world.world_key=""; world.scene_id=""; world.pending_teleport=Vector2.INF
		world.guard_kind=""; world.move_target=Vector2.INF; world.touch_axis=Vector2.ZERO
	if is_instance_valid(c3_narrative_host): c3_narrative_host.reset(); c3_narrative_host.set_process(false); c3_narrative_host.set_meta("content_scope_active",false)
	_close_phone_document()
	if is_instance_valid(library_story_host): library_story_host.reset(); library_story_host.set_process(false); library_story_host.set_meta("content_scope_active",false)
	if is_instance_valid(c3_scene_host): c3_scene_host.reset(); c3_scene_host.set_process(false); c3_scene_host.set_meta("content_scope_active",false)
	if is_instance_valid(control_center): control_center.queue_free()
	control_center=null
	State.d.ui.controlCenterOpen=false
	_close_modal(_room302_studio_active())
	_cancel_world_effect()
	if is_instance_valid(active_game):
		_retire_progressive_game(active_game)
		active_game.queue_free()
	active_game = null
	if is_instance_valid(voice_player): voice_player.stop()
	if is_instance_valid(audio_director):
		audio_director.reset()
		audio_director.setup(_read_runtime_state)
	if is_instance_valid(media_host) and media_host.has_method("_stop_current"): media_host._stop_current()
	_resume_canteen_defense_after_reset.call_deferred()

func _resume_canteen_defense_after_reset() -> void:
	# Import installs state before story_reset; fit the new scene before entry.
	if not is_inside_tree(): return
	_layout()
	_resume_world_activity()
	# Closing the import modal can queue focus while the old phone still hides
	# the world. This reset callback runs after that layout boundary. Keep any
	# real owner in either viewport; the world helper also guards phone/story UI.
	if not world_frame.is_visible_in_tree(): world_viewport.gui_release_focus()
	elif not is_instance_valid(get_viewport().gui_get_focus_owner()) and not is_instance_valid(world_viewport.gui_get_focus_owner()): _focus_world_surface()

func _play_presentation_cue(cue: String) -> void:
	if is_instance_valid(audio_director): audio_director.cue(cue)

func _game_presentation(cue: String,payload: Dictionary = {}) -> void:
	if is_instance_valid(audio_director): audio_director.cue(cue,payload)

func _presentation_visual(definition: Dictionary) -> void:
	var text := str(definition.get("title",""))
	var detail := str(definition.get("detail",""))
	if not detail.is_empty(): text += "\n" + detail
	if text.is_empty(): return
	_feedback(text,"system",maxf(.1,float(definition.get("durationMs",2600))/1000.0))

func _combine_inventory_items(a: String,b: String) -> void:
	var pair := [a,b]
	for recipe in [["theaterTicketHalfA","theaterTicketHalfB","c3_ticket_combine"],["fishingRod","decoyPaper","c3_bait"],["nylonCord","brokenNetFrame","c3_net_combine"],["fishingRod","swanMagnet","c3_magnet_combine"]]:
		if recipe[0] in pair and recipe[1] in pair:
			State.act(str(recipe[2]))
			return
	State.act("c1_combine",{"a":a,"b":b})

func _on_phone_page(page: String) -> void:
	if _library_reading_locked():return
	_cancel_library_reveal()
	if page=="control_center":
		if not _theater_departure_active():
			_cancel_world_effect()
		State.d.ui.controlCenterOpen=true
		_refresh_control_center()
		return
	world_page_origin_scene=""
	State.open_page(page)

func _on_phone_action(id: String,value: Variant) -> void:
	if is_instance_valid(phone_object_pickup): phone_object_pickup.capture_action(id,page_body,State.d)
	match id:
		"smart_classroom_notice": _feedback(str(value)); return
		"native_save_manager": CloudSaves.show_manager(); return
		"native_open_community": CommunityPortal.open_community(); return
		"native_player_account": CommunityPortal.open_account(); return
		"native_control_center_close":
			State.d.ui.controlCenterOpen=false
			_preview_phone_brightness(-1)
			_refresh_control_center()
			return
		"native_save_tools": _show_settings(); return
		"native_save_now": _save_progress(); return
		"native_reset_progress": _reset_progress(); return
	if id=="c1_checkin" and value!=null:
		# Keep the accepted controller/log result; the form owns wrong-code copy.
		checkin_feedback_depth+=1
		State.act(id,value)
		checkin_feedback_depth-=1
		return
	if value==null:
		var page: String="control_center" if State.d.ui.controlCenterOpen else str(State.d.native.page)
		for action in State.get_actions(page):
			if str(action.id)==id: _invoke_action(action); return
	State.act(id,value)

func _preview_phone_brightness(value: float) -> void:
	# Drag feedback is presentation-only; release still commits through the controller.
	if is_instance_valid(phone_chrome):
		phone_chrome.set_display_brightness(float(State.d.ui.brightness) if value<0 else value)

func _refresh_control_center() -> void:
	if is_instance_valid(control_center):
		phone.remove_child(control_center)
		control_center.queue_free()
	control_center=null
	if not State.d.ui.controlCenterOpen: return
	if control_builder==null:
		control_builder=load("res://scripts/ui/phone_pages.gd").new()
		control_builder.action_requested.connect(_on_phone_action)
		control_builder.brightness_preview_requested.connect(_preview_phone_brightness)
		control_builder.local_notice_shown.connect(_on_local_phone_notice_shown)
		control_builder.page_requested.connect(_on_phone_page)
		control_builder.presentation_requested.connect(_play_presentation_cue)
	control_center=control_builder.build("control_center",State.get_view("control_center"),State.d)
	control_center.z_index=65
	phone.add_child(control_center)

func _inspect_item_by_id(id: String) -> void:
	var items: Variant=State.content("items.config.json")
	if items is Array:
		for item in items:
			if str(item.get("id",""))==id:
				_inspect_item(item)
				return

func _run_visual_gallery() -> void:
	if not State.developer_tools_available(): return
	if not ResourceLoader.exists("res://tests/visual_gallery.gd"): return
	var runner=load("res://tests/visual_gallery.gd").new()
	get_tree().root.add_child(runner)
	runner.start(self)

func _request_quit() -> void:
	if flc_entry_mode and is_instance_valid(active_game):
		_quit_requested=true
		active_game._leave()
		return
	if _quit_requested: return
	_quit_requested = true
	await shutdown()
	get_tree().quit()

func shutdown() -> void:
	if flc_entry_mode:
		if is_instance_valid(active_game):active_game.dispose_presentation()
		if is_instance_valid(web_platform):web_platform.request_save()
		set_process(false)
		return
	# Native audio retires on the mixer thread. Await the real owners before
	# immediate test/standalone exit instead of leaking a still-playing stream.
	set_process(false)
	if is_instance_valid(chapter4_time_feedback): chapter4_time_feedback.cancel()
	if is_instance_valid(object_focus):object_focus.request_close(true)
	if is_instance_valid(world): world.set_process(false)
	if is_instance_valid(c3_scene_host): c3_scene_host.reset(); c3_scene_host.set_process(false)
	if is_instance_valid(library_story_host): library_story_host.reset(); library_story_host.set_process(false)
	if is_instance_valid(c3_narrative_host): c3_narrative_host.reset(); c3_narrative_host.set_process(false)
	_cancel_world_effect()
	if is_instance_valid(active_game):
		_retire_progressive_game(active_game)
		active_game.queue_free()
		active_game=null
	if is_instance_valid(voice_player): voice_player.stop(); voice_player.stream=null
	if is_instance_valid(battery_prank): await battery_prank.shutdown()
	if is_instance_valid(media_host): await media_host.shutdown()
	if is_instance_valid(audio_director): await audio_director.shutdown()

func _open_phone_document(config: Dictionary) -> void:
	_close_phone_document()
	var focused: Control=get_viewport().gui_get_focus_owner()
	phone_document_previous_focus=weakref(focused) if focused!=null else null
	phone_document=Control.new(); phone_document.custom_minimum_size=Vector2(424,854); phone_document.z_index=120
	phone.add_child(phone_document)
	var overlay: Control=load("res://scripts/ui/phone_document_modal.gd").new()
	overlay.setup(phone_builder,str(config.get("item_id","")),true)
	overlay.scale=Vector2.ONE*phone_builder.PHONE_SCALE
	phone_document.add_child(overlay)
	overlay.closed.connect(_close_phone_document)
	if is_instance_valid(phone_chrome): phone_chrome.set_input_blocked(true)
	_layout()

func _close_phone_document() -> void:
	if is_instance_valid(phone_document): phone_document.queue_free()
	phone_document=null
	_sync_inventory_dock_input()
	if phone_document_previous_focus!=null:
		var control=phone_document_previous_focus.get_ref()
		if is_instance_valid(control) and control.is_inside_tree(): control.grab_focus()
	phone_document_previous_focus=null
	if is_instance_valid(phone_chrome): phone_chrome.set_input_blocked(is_instance_valid(modal) or is_instance_valid(active_game))
