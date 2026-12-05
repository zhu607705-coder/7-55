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
const DormBackdrop = preload("res://scripts/ui/entry_dorm_backdrop.gd")
const CommunityPortal = preload("res://scripts/platform/community_portal.gd")
const DisplayGrade = preload("res://scripts/ui/phone_display_grade.gd")
const Protagonist := preload("res://scripts/protagonist_profile.gd")
const BUCT_SCENE := "res://campuses/buct/scenes/playable.tscn"
const HAIDIAN_SCENE := "res://campuses/buct_haidian/scenes/playable.tscn"
const CHANGPING_SCENE := "res://campuses/buct_changping/scenes/playable.tscn"
const FOLDED_SCENE := "res://scenes/chapter4_folded_chase_preview.tscn"
const ENDLESS_SCENE := "res://scenes/chapter4_endless_stair_preview.tscn"
const TREE_PILOT_SCENE := "res://campuses/buct_pilots/chaoyang/scenes/promenade.tscn"
const VERMILION := Color("a4362d")
const RESTART_IDLE_INK := Color("5f5349")
const RESTART_HOVER_INK := Color("a4362d")
const DEEP_INK := Color("1d2532")
const SELECTED_SLATE := Color("2b3e56")
const MUTED_INK := Color("463c33")
const QUIET_INK := Color("4d4239")
const SOFT_RULE := Color("c6b9a3")
const PORTRAIT_SKY := Color("98bad5")

class EntryPaperCard extends PaperPanel:
	## Xuan-paper stationery panel with a crisp integer-aligned vermilion header
	## ribbon inset cleanly inside the chamfered top corners.
	func _draw() -> void:
		super._draw()
		if size.x < 24.0 or size.y < 12.0:
			return
		draw_rect(Rect2(Vector2(4.0, 1.0), Vector2(size.x - 8.0, 4.0)), VERMILION)

class SealStamp extends Control:
	## Hand-stamped carved cinnabar stone seal ("已选") with transparent Xuan
	## paper bed (zero sticker box), double-line stone craft, organic 飞白 breaks,
	## and subtle ink grain — pinned neatly to the upper-right stamp corner.
	var label: Label
	var tilt_deg: float = -5.5
	func _init() -> void:
		mouse_filter = Control.MOUSE_FILTER_IGNORE
		custom_minimum_size = Vector2(44, 22)
		size = Vector2(44, 22)
		pivot_offset = Vector2(22, 11)
		rotation = deg_to_rad(tilt_deg)
		label = Label.new()
		label.text = "已选"
		label.mouse_filter = Control.MOUSE_FILTER_IGNORE
		label.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
		label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		label.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
		label.add_theme_font_size_override("font_size", 14)
		label.add_theme_color_override("font_color", Color(VERMILION, 0.92))
		add_child(label)
	func set_tilt(deg: float) -> void:
		tilt_deg = deg
		rotation = deg_to_rad(deg)
	func _draw() -> void:
		var r := Rect2(Vector2.ZERO, size)
		var paper := Color("fdfaf1")
		var ink := Color(VERMILION, 0.90)
		draw_rect(r.grow(-1.0), Color(VERMILION, 0.055))
		draw_rect(r.grow(-0.5), ink, false, 2.0, true)
		draw_rect(r.grow(-2.8), Color(VERMILION, 0.42), false, 1.0, true)
		# Organic stone-carved "flying white" (飞白) ink breaks strictly along the
		# outer double-line stone frame (keeping center "已选" strokes 100% legible!)
		draw_rect(Rect2(r.size.x * 0.16, 0.0, 2.8, 2.2), paper)
		draw_rect(Rect2(r.size.x * 0.70, r.size.y - 2.2, 3.0, 2.2), paper)
		draw_rect(Rect2(0.0, r.size.y * 0.58, 2.2, 2.4), paper)
		draw_rect(Rect2(r.size.x - 2.2, r.size.y * 0.22, 2.2, 2.4), paper)
		draw_rect(Rect2(r.size.x * 0.45, 0.0, 1.6, 1.8), Color(paper, 0.78))

class SpriteStand extends Control:
	## Grounds the full-body pixel sprite on a subtle elliptical foot shadow so
	## its shoes sit STRICTLY flush with the campus-ID portrait frame baseline!
	var tex_rect: TextureRect
	func _init() -> void:
		mouse_filter = Control.MOUSE_FILTER_IGNORE
		clip_contents = false
		tex_rect = TextureRect.new()
		tex_rect.mouse_filter = Control.MOUSE_FILTER_IGNORE
		tex_rect.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
		tex_rect.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
		tex_rect.texture_filter = CanvasItem.TEXTURE_FILTER_NEAREST
		tex_rect.anchor_left = -0.10; tex_rect.anchor_right = 1.10
		tex_rect.anchor_top = -0.04; tex_rect.anchor_bottom = 0.99
		add_child(tex_rect)
	func _draw() -> void:
		var cx := size.x * 0.5
		var cy := size.y - 2.0
		var rx := minf(size.x * 0.38, 17.5)
		var ry := maxf(2.6, rx * 0.24)
		var outer := PackedVector2Array()
		var core := PackedVector2Array()
		for i in 16:
			var a := float(i) / 16.0 * TAU
			outer.append(Vector2(cx + cos(a) * rx, cy + sin(a) * ry))
			core.append(Vector2(cx + cos(a) * rx * 0.62, cy + sin(a) * ry * 0.62))
		draw_colored_polygon(outer, Color(0.14, 0.12, 0.11, 0.16))
		draw_colored_polygon(core, Color(0.12, 0.10, 0.09, 0.26))

var _entry_bridge:JavaScriptObject
var _observe_callback: JavaScriptObject
var _published_snapshot: Dictionary = {}
var _digest_path := ""
var _digest_mtime := -1
var _digest_dirty := true
var _digest := ""
var _title_font_var: FontVariation
var _eyebrow_font_var: FontVariation
var _focus_styles: Array[StyleBoxFlat] = []
var _keyboard_focus_visible := false
var dorm_backdrop: Control
var flc_button: Button
var opening := false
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
var eyebrow_row: HBoxContainer
var eyebrow: Label
var eyebrow_campus: Label
var header_box: VBoxContainer
var title_row: HBoxContainer
var short_rule: ColorRect
var short_subtitle: Label
var short_spacer: Control
var short_save_note: Label
var rule_wrap: MarginContainer
var rule_row: HBoxContainer
var subtitle: Label
var card: PanelContainer
var story_button: Button
var story_action_wrap: MarginContainer
var protagonist_wrap: MarginContainer
var protagonist_picker: HBoxContainer
var protagonist_buttons: Array[Button] = []
var _protagonist_cards: Array[Dictionary] = []
var _protagonist_pending := ""
var _protagonist_save_path := ""
var community_button: Button
var account_button: Button
var save_label: Label
var restart_button: Button
var manage_button: Button
var campus_button: Button
var haidian_button: Button
var changping_button: Button
var content_scroll: ScrollContainer
var content_pad: MarginContainer
var content: VBoxContainer
var title: Label
var detail: Label
var story_heading: Label
var story_heading_row: HBoxContainer
var campus_heading: Label
var title_rule: ColorRect
var footer_divider: Control
var footer_box: VBoxContainer
var footer_rule: ColorRect
var _footer_vrules: Array[ColorRect] = []
var brightness_grade: Control
var _content_cover_active := false
var _visible_before_content_cover := true
var _focus_before_content_cover: WeakRef
var _focus_behavior_before_content_cover: int
var _layout_key: Array = []
var _layout_density := 0
var _applied_layout_density := -1

func _init_custom_resources() -> void:
	_title_font_var = FontVariation.new()
	_title_font_var.base_font = Typography.display_font().base_font
	_title_font_var.fallbacks = Typography.display_font().fallbacks
	_title_font_var.spacing_glyph = 5
	_eyebrow_font_var = FontVariation.new()
	_eyebrow_font_var.base_font = Typography.body_font().base_font
	_eyebrow_font_var.fallbacks = Typography.body_font().fallbacks
	_eyebrow_font_var.spacing_glyph = 1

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
	_init_custom_resources()
	# Full-bleed sunlit Zijingang morning dorm matching the opening screen,
	# rendered procedurally without eagerly pulling Chapter 2 room plates into boot.
	var background:=DormBackdrop.new()
	background.name="EntryDormBackdrop"
	background.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	add_child(background)
	dorm_backdrop=background
	# Editorial Xuan-paper card with inset vermilion binding ribbon and soft depth shadow.
	card=EntryPaperCard.new();add_child(card)
	var style:=UiMaterial.panel_style("paper",{},Vector2(26,22))
	card.set_meta("tactile_paper_ink",true)
	style.bg_color=PaperInk.PAPER
	style.border_color=Color.TRANSPARENT
	style.set_border_width_all(0)
	style.set_corner_radius_all(4);style.anti_aliasing=true
	style.shadow_color=Color(0.05,0.07,0.11,0.34);style.shadow_size=18;style.shadow_offset=Vector2(0,6)
	card.add_theme_stylebox_override("panel",style)
	content_scroll=ScrollContainer.new();content_scroll.name="EntryContentScroll"
	content_scroll.horizontal_scroll_mode=ScrollContainer.SCROLL_MODE_DISABLED
	content_scroll.follow_focus=true;card.add_child(content_scroll)
	content_pad=MarginContainer.new()
	content_pad.size_flags_horizontal=Control.SIZE_EXPAND_FILL
	content_pad.add_theme_constant_override("margin_left",5)
	content_pad.add_theme_constant_override("margin_right",5)
	content_pad.add_theme_constant_override("margin_top",5)
	content_pad.add_theme_constant_override("margin_bottom",5)
	content_scroll.add_child(content_pad)
	content=VBoxContainer.new();content.add_theme_constant_override("separation",10)
	content.size_flags_horizontal=Control.SIZE_EXPAND_FILL;content_pad.add_child(content)

	# --- Header Band (Tight Gestalt lockup: eyebrow -> 7:55 -> vermilion rule + tagline) ---
	header_box=VBoxContainer.new()
	header_box.add_theme_constant_override("separation",0)
	content.add_child(header_box)
	eyebrow_row=HBoxContainer.new()
	eyebrow_row.add_theme_constant_override("separation",7)
	eyebrow_row.alignment=BoxContainer.ALIGNMENT_BEGIN
	header_box.add_child(eyebrow_row)
	eyebrow=Label.new();eyebrow.text="浙江大学"
	eyebrow.add_theme_font_size_override("font_size",14)
	eyebrow.add_theme_color_override("font_color",MUTED_INK)
	eyebrow_row.add_child(eyebrow)
	var eyebrow_dot:=ColorRect.new();eyebrow_dot.color=Color(VERMILION,0.68)
	eyebrow_dot.custom_minimum_size=Vector2(3,3)
	eyebrow_dot.size_flags_vertical=Control.SIZE_SHRINK_CENTER
	eyebrow_dot.mouse_filter=Control.MOUSE_FILTER_IGNORE
	eyebrow_row.add_child(eyebrow_dot)
	eyebrow_campus=Label.new();eyebrow_campus.text="紫金港校区"
	eyebrow_campus.add_theme_font_size_override("font_size",14)
	eyebrow_campus.add_theme_color_override("font_color",MUTED_INK)
	eyebrow_row.add_child(eyebrow_campus)

	title_row=HBoxContainer.new()
	title_row.add_theme_constant_override("separation",8)
	title_row.alignment=BoxContainer.ALIGNMENT_BEGIN
	header_box.add_child(title_row)
	title=Label.new();title.text="7:55"
	title.add_theme_font_size_override("font_size",52)
	title.add_theme_color_override("font_color",DEEP_INK)
	title_row.add_child(title)
	short_rule=ColorRect.new();short_rule.color=VERMILION
	short_rule.custom_minimum_size=Vector2(14,2)
	short_rule.size_flags_vertical=Control.SIZE_SHRINK_CENTER
	short_rule.mouse_filter=Control.MOUSE_FILTER_IGNORE
	short_rule.visible=false
	title_row.add_child(short_rule)
	short_subtitle=Label.new();short_subtitle.text="清晨，从寝室开始。"
	short_subtitle.add_theme_font_size_override("font_size",14)
	short_subtitle.add_theme_color_override("font_color",MUTED_INK)
	short_subtitle.size_flags_vertical=Control.SIZE_SHRINK_CENTER
	short_subtitle.visible=false
	title_row.add_child(short_subtitle)
	short_spacer=Control.new()
	short_spacer.size_flags_horizontal=Control.SIZE_EXPAND_FILL
	short_spacer.mouse_filter=Control.MOUSE_FILTER_IGNORE
	short_spacer.visible=false
	title_row.add_child(short_spacer)
	short_save_note=Label.new();short_save_note.text=""
	short_save_note.add_theme_font_size_override("font_size",14)
	short_save_note.add_theme_color_override("font_color",QUIET_INK)
	short_save_note.size_flags_vertical=Control.SIZE_SHRINK_CENTER
	short_save_note.visible=false
	title_row.add_child(short_save_note)

	# Compensate MorningNote display font's built-in lower descender space so
	# "清晨，从寝室开始。" locks tightly under "7:55" with crisp breathing air below!
	rule_wrap=MarginContainer.new()
	rule_wrap.add_theme_constant_override("margin_top",-8)
	rule_wrap.add_theme_constant_override("margin_bottom",6)
	header_box.add_child(rule_wrap)
	rule_row=HBoxContainer.new();rule_row.add_theme_constant_override("separation",9)
	rule_row.alignment=BoxContainer.ALIGNMENT_BEGIN
	rule_wrap.add_child(rule_row)
	title_rule=ColorRect.new();title_rule.color=VERMILION
	title_rule.custom_minimum_size=Vector2(24,2);title_rule.size_flags_vertical=Control.SIZE_SHRINK_CENTER
	title_rule.mouse_filter=Control.MOUSE_FILTER_IGNORE;rule_row.add_child(title_rule)
	subtitle=Label.new();subtitle.text="清晨，从寝室开始。"
	subtitle.add_theme_font_size_override("font_size",14)
	subtitle.add_theme_color_override("font_color",Color("483d34"))
	rule_row.add_child(subtitle)

	# --- Story & Protagonist Section ---
	story_heading_row=HBoxContainer.new()
	story_heading_row.add_theme_constant_override("separation",10)
	content.add_child(story_heading_row)
	story_heading=_section_title("主线故事");story_heading_row.add_child(story_heading)
	var heading_line:=ColorRect.new();heading_line.color=SOFT_RULE
	heading_line.custom_minimum_size=Vector2(0,1)
	heading_line.size_flags_horizontal=Control.SIZE_EXPAND_FILL
	heading_line.size_flags_vertical=Control.SIZE_SHRINK_CENTER
	heading_line.mouse_filter=Control.MOUSE_FILTER_IGNORE
	story_heading_row.add_child(heading_line)
	_build_protagonist_picker()
	story_action_wrap=MarginContainer.new()
	story_action_wrap.size_flags_horizontal=Control.SIZE_EXPAND_FILL
	story_action_wrap.add_theme_constant_override("margin_top",4)
	story_action_wrap.add_theme_constant_override("margin_bottom",2)
	content.add_child(story_action_wrap)
	story_button=_button("进入主线故事",open_story);story_button.name="ContinueStory"
	story_button.set_meta("tactile_paper_ink",true)
	story_button.set_meta("tactile_variant","primary")
	story_button.set_meta("tactile_keep_layout",true)
	story_action_wrap.add_child(story_button)
	NativeUi.apply_button(story_button,UiMaterial.NAVY,UiMaterial.PAPER,UiMaterial.NAVY,0,1,18)
	_paper_focus(story_button)
	detail=Label.new();detail.text="" if ReleaseContent.story_only() else "不影响主线进度"
	if not ReleaseContent.chapter_available(3):
		detail.text=ReleaseContent.CHAPTER_LIMIT_NOTICE
		detail.autowrap_mode=TextServer.AUTOWRAP_WORD_SMART
	detail.name="ChapterAvailabilityNotice"
	detail.add_theme_font_size_override("font_size",14);detail.add_theme_color_override("font_color",MUTED_INK);content.add_child(detail)
	detail.visible=not detail.text.is_empty()

	# --- Secondary Play Mode (Frameless calm exploration invite — zero second form box!) ---
	flc_button=_button("未来学习中心·自由探索  →",open_flc);flc_button.name="OpenFutureLearningCenter"
	flc_button.set_meta("tactile_paper_ink",true)
	flc_button.set_meta("tactile_variant","ghost")
	flc_button.set_meta("tactile_size","lg")
	flc_button.set_meta("tactile_keep_layout",true)
	flc_button.modulate=Color.WHITE
	content.add_child(flc_button)
	if OS.has_feature("web"): flc_button.disabled=not CloudSaves.can_enter()
	_paper_focus(flc_button)

	# --- Research Campuses (Dev / Full Pack Only) ---
	if ReleaseContent.campuses_available():
		campus_heading=_section_title("独立校园漫游");content.add_child(campus_heading)
		content.move_child(campus_heading,flc_button.get_index())
		campus_button=_button("朝阳校园漫游",open_campus);campus_button.name="OpenBuctCampus";content.add_child(campus_button)
		haidian_button=_button("海淀校园漫游",open_haidian);haidian_button.name="OpenBuctHaidian";content.add_child(haidian_button)
		changping_button=_button("昌平校园漫游",open_changping);changping_button.name="OpenBuctChangping";content.add_child(changping_button)

	# --- Quiet Utility Footer (Whitespace separation groups status + links cleanly) ---
	var has_footer := OS.has_feature("web") or CommunityPortal.available()
	if has_footer:
		footer_divider=Control.new();footer_divider.custom_minimum_size=Vector2(0,8)
		footer_divider.mouse_filter=Control.MOUSE_FILTER_IGNORE
		content.add_child(footer_divider)
		footer_box=VBoxContainer.new()
		footer_box.add_theme_constant_override("separation",2)
		footer_box.size_flags_horizontal=Control.SIZE_EXPAND_FILL
		content.add_child(footer_box)
	if OS.has_feature("web"):
		save_label=Label.new();save_label.autowrap_mode=TextServer.AUTOWRAP_WORD_SMART
		save_label.horizontal_alignment=HORIZONTAL_ALIGNMENT_CENTER
		save_label.add_theme_font_size_override("font_size",14)
		save_label.add_theme_color_override("font_color",QUIET_INK)
		footer_box.add_child(save_label)
		footer_rule=ColorRect.new();footer_rule.color=Color(SOFT_RULE,0.55)
		footer_rule.custom_minimum_size=Vector2(0,1);footer_rule.mouse_filter=Control.MOUSE_FILTER_IGNORE
		footer_box.add_child(footer_rule)
		var links_row:=HBoxContainer.new();links_row.add_theme_constant_override("separation",2);footer_box.add_child(links_row)
		manage_button=_ghost_button("存档管理",CloudSaves.show_manager);manage_button.name="ManageStorySaves";links_row.add_child(manage_button)
		links_row.add_child(_vrule())
		if CommunityPortal.available():
			account_button=_ghost_button("玩家账号",CommunityPortal.open_account);account_button.name="OpenPlayerAccount";links_row.add_child(account_button)
			links_row.add_child(_vrule())
			community_button=_ghost_button("共创平台 ↗",CommunityPortal.open_community);community_button.name="OpenCommunity"
			community_button.tooltip_text="在共创平台分享经历、反馈卡点、看制作进展"
			community_button.size_flags_stretch_ratio=1.24
			links_row.add_child(community_button)
			links_row.add_child(_vrule())
		restart_button=_restart_ghost_button("重新开始",CloudSaves.request_restart);restart_button.name="RestartStory"
		links_row.add_child(restart_button)
		CloudSaves.status_changed.connect(_sync_cloud_controls);_sync_cloud_controls()
	else:
		_sync_protagonist_picker()
		if CommunityPortal.available():
			var community_row:=HBoxContainer.new();community_row.add_theme_constant_override("separation",4);footer_box.add_child(community_row)
			community_button=_ghost_button("共创平台 ↗",CommunityPortal.open_community);community_button.name="OpenCommunity"
			community_button.tooltip_text="在共创平台分享经历、反馈卡点、看制作进展"
			community_row.add_child(community_button)
			community_row.add_child(_vrule())
			account_button=_ghost_button("玩家账号",CommunityPortal.open_account);account_button.name="OpenPlayerAccount";community_row.add_child(account_button)

	if not State.save_compatibility_error.is_empty():
		story_button.disabled=true;flc_button.disabled=true
		detail.autowrap_mode=TextServer.AUTOWRAP_WORD_SMART
		detail.text=State.save_compatibility_error;detail.visible=true
	if DeveloperTools.available():
		preview_button=_button("动画与原型预览",open_previews);preview_button.name="OpenPrototypePreviews";content.add_child(preview_button)
	if DeveloperTools.available(): _build_preview_menu()
	_apply_entry_fonts()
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
	if OS.has_feature("web"):
		JavaScriptBridge.eval("""(()=>{
			let data='{}';
			const bridge={observe:null, publish:raw=>{data=raw}};
			Object.defineProperty(window,'__GODOT_755__',{configurable:true,value:Object.freeze({snapshot:()=>{
				if(bridge.observe){bridge.observe();}
				return JSON.parse(data);
			}})});
			window.__FLC_ENTRY_READONLY__=bridge;
		})()""",true)
		_entry_bridge=JavaScriptBridge.get_interface("__FLC_ENTRY_READONLY__")
		# Publish readiness and its receipt together; never expose a bare entry flag.
		_entry_bridge.publish(JSON.stringify(entry_snapshot()))
		_observe_callback = JavaScriptBridge.create_callback(_observe_entry)
		_entry_bridge.observe = _observe_callback
		JavaScriptBridge.eval("delete window.__FLC_ENTRY_READONLY__",true)
	set_process(false)

func _apply_entry_fonts() -> void:
	Typography.apply_body_text_tree(content)
	if is_instance_valid(preview_menu):
		Typography.apply_body_text_tree(preview_menu)
	Typography.apply_display(title)
	title.add_theme_font_override("font", _title_font_var)
	eyebrow.add_theme_font_override("font", _eyebrow_font_var)
	eyebrow_campus.add_theme_font_override("font", _eyebrow_font_var)
	Typography.apply_display(story_button)
	for meta in _protagonist_cards:
		Typography.apply_display(meta.caption)
		Typography.apply_display(meta.seal.label)

func _set_keyboard_focus_visible(show_ring: bool) -> void:
	if _keyboard_focus_visible == show_ring:
		return
	_keyboard_focus_visible = show_ring
	var bw := 2 if show_ring else 0
	for fs in _focus_styles:
		fs.set_border_width_all(bw)
	queue_redraw()

func _input(event: InputEvent) -> void:
	if not is_visible_in_tree():
		return
	if event is InputEventKey and event.pressed:
		if event.keycode in [KEY_TAB, KEY_UP, KEY_DOWN, KEY_LEFT, KEY_RIGHT]:
			_set_keyboard_focus_visible(true)
	elif event is InputEventJoypadButton and event.pressed:
		_set_keyboard_focus_visible(true)
	elif (event is InputEventMouseButton or event is InputEventScreenTouch) and event.pressed:
		_set_keyboard_focus_visible(false)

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

func _snapshot_buttons() -> Array[Button]:
	var entry_buttons: Array[Button] = [story_button,flc_button,campus_button,haidian_button,changping_button,preview_button]
	entry_buttons.append_array(protagonist_buttons)
	if not ReleaseContent.chapter_available(3): entry_buttons.append_array([restart_button,manage_button])
	return entry_buttons

func _read_controls() -> Array:
	# Read live control rects on explicit snapshot observation (idle _process never calls this),
	# so container layout shifts after _ready() or reload can never leave stale pre-layout rects.
	var controls: Array = []
	for button: Button in _snapshot_buttons():
		if not is_instance_valid(button) or not button.is_visible_in_tree():continue
		var rect:=button.get_global_rect()
		controls.append({"name":str(button.name),"text":button.text,"type":"Button","disabled":button.disabled or opening,"pressed":button.button_pressed,"rect":{"x":rect.position.x,"y":rect.position.y,"width":rect.size.x,"height":rect.size.y}})
	if not ReleaseContent.chapter_available(3) and detail.is_visible_in_tree():
		var rect := detail.get_global_rect()
		controls.append({"name":str(detail.name),"text":detail.text,"type":"Label","disabled":false,"rect":{"x":rect.position.x,"y":rect.position.y,"width":rect.size.x,"height":rect.size.y}})
	return controls

func entry_snapshot()->Dictionary:
	var bounds:=get_viewport_rect()
	return {"entry":true,"savePersistence":get_tree().root.get_meta("flc_exit_receipt",{}).duplicate(true),"saveDigest":_entry_save_digest(),"engine":"Godot","sampleFrame":Engine.get_process_frames(),"visibleControls":_read_controls(),"viewport":{"x":bounds.position.x,"y":bounds.position.y,"width":bounds.size.x,"height":bounds.size.y},"content":WebContent.read_snapshot()}

func _observe_entry(_args: Array) -> void:
	# Explicit read-only bridge observation: zero work during idle playback,
	# always fresh layout, CloudSaves state, and WebContent snapshot on query.
	var snapshot := entry_snapshot()
	if snapshot != _published_snapshot:
		_entry_bridge.publish(JSON.stringify(snapshot))
		_published_snapshot = snapshot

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

func _vrule() -> ColorRect:
	var line := ColorRect.new()
	line.color = SOFT_RULE
	line.custom_minimum_size = Vector2(1, 14)
	line.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	line.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_footer_vrules.append(line)
	return line

func _button(text: String, action: Callable) -> Button:
	var result:=Button.new();result.text=text;result.custom_minimum_size.y=48
	Typography.apply_body(result)
	NativeUi.apply_button(result,UiMaterial.PAPER,UiMaterial.INK,UiMaterial.PAPER_EDGE,0,1,14)
	result.clip_text=true;result.text_overrun_behavior=TextServer.OVERRUN_TRIM_ELLIPSIS
	result.pressed.connect(action)
	return result

func _ghost_button(text: String, action: Callable) -> Button:
	var result := _button(text, action)
	result.custom_minimum_size.y = 44
	result.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	var compact_pad := NativeUi.box(Color.TRANSPARENT, Color.TRANSPARENT, 0, 2, Vector2(2, 0))
	result.add_theme_stylebox_override("normal", compact_pad)
	result.set_meta("tactile_paper_ink", true)
	result.set_meta("tactile_variant", "ghost")
	result.set_meta("tactile_size", "md")
	result.set_meta("tactile_keep_layout", true)
	result.modulate = Color(1.0, 1.0, 1.0, 0.96)
	_paper_focus(result)
	return result

func _restart_ghost_button(text: String, action: Callable) -> Button:
	# Quiet subordinate warm-ink at rest (never competes with primary/brand red!),
	# revealing muted cinnabar caution ONLY on intentional hover or press!
	var result := _button(text, action)
	result.custom_minimum_size.y = 44
	result.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	result.set_meta("tactile_exempt", true)
	var idle := NativeUi.box(Color.TRANSPARENT, Color.TRANSPARENT, 0, 2, Vector2(2, 0))
	var hover := NativeUi.box(Color(VERMILION, 0.08), Color.TRANSPARENT, 0, 2, Vector2(2, 0))
	var pressed := NativeUi.box(Color(VERMILION, 0.14), Color.TRANSPARENT, 0, 2, Vector2(2, 0))
	result.add_theme_stylebox_override("normal", idle)
	result.add_theme_stylebox_override("hover", hover)
	result.add_theme_stylebox_override("pressed", pressed)
	result.add_theme_stylebox_override("hover_pressed", pressed)
	result.add_theme_stylebox_override("disabled", idle)
	result.add_theme_color_override("font_color", RESTART_IDLE_INK)
	result.add_theme_color_override("font_hover_color", RESTART_HOVER_INK)
	result.add_theme_color_override("font_pressed_color", RESTART_HOVER_INK)
	result.add_theme_color_override("font_hover_pressed_color", RESTART_HOVER_INK)
	result.add_theme_color_override("font_focus_color", RESTART_HOVER_INK)
	result.add_theme_color_override("font_disabled_color", MUTED_INK)
	_paper_focus(result)
	return result

func _section_title(text: String) -> Label:
	var label:=Label.new();label.text=text
	label.add_theme_font_size_override("font_size",14);label.add_theme_color_override("font_color",MUTED_INK)
	return label

func _build_protagonist_picker() -> void:
	protagonist_wrap = MarginContainer.new()
	protagonist_wrap.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	protagonist_wrap.add_theme_constant_override("margin_top", 4)
	content.add_child(protagonist_wrap)
	protagonist_picker = HBoxContainer.new()
	protagonist_picker.name = "OpeningProtagonistPicker"
	protagonist_picker.add_theme_constant_override("separation", 10)
	protagonist_wrap.add_child(protagonist_picker)
	var group := ButtonGroup.new()
	var specs := [
		[
			Protagonist.MALE, "男主角", "ChooseMaleProtagonist",
			"res://assets/native/campus_card/lin_xingyu_portrait.png",
			"res://assets/native/library_animation_20261105/player_down_idle.png",
		],
		[
			Protagonist.FEMALE, "女主角", "ChooseFemaleProtagonist",
			Protagonist.FEMALE_ROOT + "portrait.png",
			Protagonist.FEMALE_ROOT + "player_down_idle.png",
		],
	]
	for spec in specs:
		var option := _button(spec[1], _choose_protagonist.bind(spec[0]))
		option.name = spec[2]
		option.toggle_mode = true
		option.button_group = group
		option.set_meta("tactile_exempt", true)
		option.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		option.size_flags_stretch_ratio = 1.0
		for ckey in ["font_color", "font_hover_color", "font_pressed_color", "font_hover_pressed_color", "font_focus_color", "font_disabled_color"]:
			option.add_theme_color_override(ckey, Color.TRANSPARENT)
		var normal_style := NativeUi.box(Color("ebe2d0"), Color("c8baa1"), 1, 3, Vector2(0, 0))
		var hover_style := NativeUi.box(Color("f8f2e4"), Color("7f7060"), 1, 3, Vector2(0, 0))
		var selected_style := NativeUi.box(Color("fdfaf1"), SELECTED_SLATE, 2, 3, Vector2(0, 0))
		option.add_theme_stylebox_override("normal", normal_style)
		option.add_theme_stylebox_override("hover", hover_style)
		option.add_theme_stylebox_override("pressed", selected_style)
		option.add_theme_stylebox_override("hover_pressed", selected_style)
		_paper_focus(option)

		var margin := MarginContainer.new()
		margin.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
		margin.mouse_filter = Control.MOUSE_FILTER_IGNORE
		margin.add_theme_constant_override("margin_left", 10)
		margin.add_theme_constant_override("margin_right", 10)
		margin.add_theme_constant_override("margin_top", 12)
		margin.add_theme_constant_override("margin_bottom", 10)
		option.add_child(margin)

		var card_box := BoxContainer.new()
		card_box.vertical = true
		card_box.alignment = BoxContainer.ALIGNMENT_CENTER
		card_box.add_theme_constant_override("separation", 6)
		card_box.mouse_filter = Control.MOUSE_FILTER_IGNORE
		margin.add_child(card_box)

		var visual_stage := HBoxContainer.new()
		visual_stage.alignment = BoxContainer.ALIGNMENT_CENTER
		visual_stage.add_theme_constant_override("separation", 6)
		visual_stage.mouse_filter = Control.MOUSE_FILTER_IGNORE
		card_box.add_child(visual_stage)

		# Matted warm-white campus-ID photo frame
		var portrait_frame := PanelContainer.new()
		portrait_frame.mouse_filter = Control.MOUSE_FILTER_IGNORE
		portrait_frame.size_flags_vertical = Control.SIZE_SHRINK_END
		var pframe_style := StyleBoxFlat.new()
		pframe_style.bg_color = Color("fdfaf3")
		pframe_style.border_color = Color("b5a894")
		pframe_style.set_border_width_all(1)
		pframe_style.set_corner_radius_all(2)
		pframe_style.content_margin_left = 2; pframe_style.content_margin_right = 2
		pframe_style.content_margin_top = 2; pframe_style.content_margin_bottom = 3
		portrait_frame.add_theme_stylebox_override("panel", pframe_style)
		visual_stage.add_child(portrait_frame)

		var portrait_clip := ColorRect.new()
		portrait_clip.color = PORTRAIT_SKY
		portrait_clip.clip_contents = true
		portrait_clip.mouse_filter = Control.MOUSE_FILTER_IGNORE
		portrait_clip.custom_minimum_size = Vector2(60, 72)
		portrait_frame.add_child(portrait_clip)

		var portrait_tex := TextureRect.new()
		portrait_tex.mouse_filter = Control.MOUSE_FILTER_IGNORE
		if spec[0] == Protagonist.FEMALE:
			# Match female head-and-shoulder framing 1:1 with male campus ID photo
			portrait_tex.anchor_left = -0.07; portrait_tex.anchor_right = 1.07
			portrait_tex.anchor_top = -0.01; portrait_tex.anchor_bottom = 1.13
		else:
			portrait_tex.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
		portrait_tex.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
		portrait_tex.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_COVERED
		portrait_tex.texture_filter = CanvasItem.TEXTURE_FILTER_NEAREST
		if ResourceLoader.exists(spec[3]):
			portrait_tex.texture = load(spec[3])
		portrait_clip.add_child(portrait_tex)

		# Grounded RPG miniature tightly paired beside portrait sharing exact bottom baseline
		var sprite_stand := SpriteStand.new()
		sprite_stand.size_flags_vertical = Control.SIZE_SHRINK_END
		sprite_stand.custom_minimum_size = Vector2(40, 52)
		if ResourceLoader.exists(spec[4]):
			sprite_stand.tex_rect.texture = load(spec[4])
		visual_stage.add_child(sprite_stand)

		# Crisp prominent protagonist caption
		var caption := Label.new()
		caption.text = spec[1]
		caption.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		caption.mouse_filter = Control.MOUSE_FILTER_IGNORE
		caption.add_theme_font_size_override("font_size", 15)
		caption.add_theme_color_override("font_color", DEEP_INK)
		card_box.add_child(caption)

		# Authentic hand-stamped carved cinnabar seal pinned neatly in top-right corner
		var seal := SealStamp.new()
		seal.anchor_left = 1.0; seal.anchor_right = 1.0
		seal.anchor_top = 0.0; seal.anchor_bottom = 0.0
		seal.offset_left = -44.0; seal.offset_right = -6.0
		seal.offset_top = 5.0; seal.offset_bottom = 25.0
		option.add_child(seal)

		protagonist_picker.add_child(option)
		protagonist_buttons.append(option)
		_protagonist_cards.append({
			"button": option,
			"margin": margin,
			"card_box": card_box,
			"visual_stage": visual_stage,
			"portrait_frame": portrait_frame,
			"portrait_clip": portrait_clip,
			"portrait_tex": portrait_tex,
			"sprite_stand": sprite_stand,
			"caption": caption,
			"seal": seal,
		})
	var male := protagonist_buttons[0]
	var female := protagonist_buttons[1]
	male.focus_neighbor_right = male.get_path_to(female)
	female.focus_neighbor_left = female.get_path_to(male)

func _choose_protagonist(variant: String) -> void:
	_protagonist_pending = variant
	_sync_protagonist_picker()

func _sync_protagonist_picker() -> void:
	if _protagonist_save_path != State.SAVE_PATH:
		_protagonist_save_path = State.SAVE_PATH
		_protagonist_pending = ""
	var can_choose := State.save_compatibility_error.is_empty() and State.at_unstarted_opening() and (not OS.has_feature("web") or CloudSaves.can_enter())
	protagonist_picker.visible = can_choose
	if is_instance_valid(protagonist_wrap):
		protagonist_wrap.visible = can_choose
	story_heading.text = "选择主角" if can_choose else "主线故事"
	story_button.focus_neighbor_top = story_button.get_path_to(protagonist_buttons[0]) if can_choose else NodePath()
	var selected := _protagonist_pending if not _protagonist_pending.is_empty() else Protagonist.variant(State.d)
	if is_instance_valid(dorm_backdrop) and dorm_backdrop.has_method("set_protagonist_variant"):
		dorm_backdrop.set_protagonist_variant(selected)
	for index in protagonist_buttons.size():
		var variant: String = Protagonist.VARIANTS[index]
		var option := protagonist_buttons[index]
		var active := variant == selected
		var caption_text := "女主角" if variant == Protagonist.FEMALE else "男主角"
		option.focus_neighbor_bottom = option.get_path_to(story_button)
		option.set_pressed_no_signal(active)
		option.text = caption_text + " · 已选" if active else caption_text
		var meta: Dictionary = _protagonist_cards[index]
		meta.seal.visible = active
		if active:
			Typography.apply_display(meta.caption)
		else:
			Typography.apply_body(meta.caption)
		meta.caption.add_theme_color_override("font_color", DEEP_INK if active else MUTED_INK)
		# Keep natural colors crisp and clear (ZERO milky fog & ZERO greyscale);
		# distinguish selected vs unselected cleanly via card fill, navy frame,
		# caption weight, and upper-right hand-stamped cinnabar seal.
		meta.portrait_tex.material = null
		meta.sprite_stand.tex_rect.material = null
		meta.portrait_clip.color = PORTRAIT_SKY
		meta.portrait_frame.modulate = Color.WHITE
		meta.sprite_stand.modulate = Color.WHITE if active else Color(0.95, 0.94, 0.92, 0.86)
	_layout.call_deferred()

func _paper_focus(button: Button) -> void:
	# Focus-visible contract: border_color is ALWAYS PaperInk.FOCUS (preserving
	# keyboard/gamepad static red focus). expand_margin=4.5 with 2px inward border
	# produces a crisp 2.5px Xuan-paper air gap while preserving card inter-gap!
	var focus:=StyleBoxFlat.new()
	focus.draw_center=false
	focus.bg_color=Color.TRANSPARENT
	focus.border_color=PaperInk.FOCUS
	focus.set_border_width_all(2 if _keyboard_focus_visible else 0)
	focus.set_expand_margin_all(4.5)
	focus.set_corner_radius_all(6)
	_focus_styles.append(focus)
	button.add_theme_stylebox_override("focus",focus)

func _compact_save_hint(raw: String) -> String:
	if raw.is_empty():
		return ""
	if "游客" in raw:
		return "游客·本机存档"
	if "正在" in raw:
		return "读取存档中…"
	return raw.replace(" · ", "·").substr(0, 14)

func _layout() -> void:
	if not is_inside_tree() or not is_instance_valid(card) or not card.visible:return
	var available:=get_viewport_rect().size
	var is_wide_short := available.x >= 600.0 and available.y < 460.0 and not previews_open
	var is_wide_desktop := available.x >= 1360.0 and available.y >= 820.0
	var is_mobile_sheet := available.y > available.x * 1.35 and available.x < 460.0 and not previews_open
	var width: float
	if previews_open:
		width = minf(640.0, available.x - 28.0)
	elif is_wide_desktop:
		width = 424.0
	elif available.x >= 1100.0:
		width = 372.0
	elif is_wide_short:
		width = minf(364.0, available.x - 28.0)
	elif is_mobile_sheet:
		width = available.x
	else:
		width = minf(362.0, available.x - 28.0)
	var layout_key:=[available,previews_open,protagonist_picker.visible,detail.text,
		save_label.text if is_instance_valid(save_label) else "",content.get_child_count()]
	var layout_changed:=layout_key!=_layout_key
	if layout_changed:
		_layout_key=layout_key
		_layout_density=2 if available.y<420 else 1 if available.y<660 else 0
	var content_height:=0.0
	var edge:=12.0
	card.size.x=width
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
		var panel_style: StyleBoxFlat=card.get_theme_stylebox("panel")
		var pad_x := content_pad.get_theme_constant("margin_left") + content_pad.get_theme_constant("margin_right")
		var scroll_reserve := 16.0 if (is_mobile_sheet and candidate == 2) else 0.0
		var inner_w:=maxf(120.0,width-panel_style.get_minimum_size().x-float(pad_x)-scroll_reserve)
		if not is_equal_approx(content_pad.custom_minimum_size.x,inner_w+float(pad_x)):
			content_pad.custom_minimum_size.x=inner_w+float(pad_x)
		if not is_equal_approx(content.custom_minimum_size.x,inner_w):
			content.custom_minimum_size.x=inner_w
		for wrap_label: Label in [detail, save_label]:
			if is_instance_valid(wrap_label) and wrap_label.autowrap_mode != TextServer.AUTOWRAP_OFF:
				if not is_equal_approx(wrap_label.size.x, inner_w):
					wrap_label.size.x = inner_w
				if not is_equal_approx(wrap_label.custom_minimum_size.x, inner_w):
					wrap_label.custom_minimum_size.x = inner_w
				wrap_label.update_minimum_size()
		protagonist_picker.update_minimum_size()
		content.update_minimum_size()
		content_pad.update_minimum_size()
		edge=4.0 if candidate==2 else 12.0
		content_height=content_pad.get_combined_minimum_size().y
		var margins:=panel_style.get_minimum_size().y
		if previews_open or content_height+margins<=available.y-edge*2:break
	var panel_margins:=card.get_theme_stylebox("panel").get_minimum_size().y
	content_scroll.custom_minimum_size.y=maxf(0,minf(content_height,available.y-edge*2-panel_margins))
	if is_mobile_sheet and content_height + panel_margins > available.y - edge * 2:
		var ps_overflow: StyleBoxFlat = card.get_theme_stylebox("panel")
		var px_overflow := content_pad.get_theme_constant("margin_left") + content_pad.get_theme_constant("margin_right")
		var shrunk_w := maxf(120.0, width - ps_overflow.get_minimum_size().x - float(px_overflow) - 18.0)
		content_pad.custom_minimum_size.x = shrunk_w + float(px_overflow)
		content.custom_minimum_size.x = shrunk_w
		for wrap_label: Label in [detail, save_label]:
			if is_instance_valid(wrap_label) and wrap_label.autowrap_mode != TextServer.AUTOWRAP_OFF:
				wrap_label.size.x = shrunk_w
				wrap_label.custom_minimum_size.x = shrunk_w
				wrap_label.update_minimum_size()
		content.update_minimum_size()
		content_pad.update_minimum_size()
	if previews_open:
		preview_scroll.custom_minimum_size=Vector2(0,maxf(90,minf(540,available.y-210)))
	card.size=Vector2(width,0)
	# Desktop & short-landscape dock right so the sunlit morning window, sleeping
	# protagonist, and 4-seat connected desk & overhead cabinets stay rich on the left;
	# mobile portrait docks as an edge-to-edge bottom stationery sheet (zero gutter).
	var actual_w := maxf(width, card.get_combined_minimum_size().x)
	var x: float = (available.x - actual_w) / 2.0
	if is_mobile_sheet:
		x = 0.0
	elif available.x >= 1100.0 and not previews_open:
		x = available.x - actual_w - available.x * (0.028 if is_wide_desktop else 0.026)
	elif is_wide_short:
		x = available.x - actual_w - maxf(14.0, available.x * 0.017)
	if not is_mobile_sheet:
		x = clampf(x, edge, maxf(edge, available.x - actual_w - edge))
	var card_h := card.get_combined_minimum_size().y
	var free_y := maxf(0.0, available.y - card_h - edge * 2.0)
	var y: float
	if is_mobile_sheet:
		y = maxf(0.0, available.y - card_h)
	elif available.x >= 1100.0 and not previews_open:
		# Lift desktop card gently above the glowing 7:55 desk smartphone (~50px clear!)
		y = edge + free_y * (0.42 if is_wide_desktop else 0.34)
	elif available.y > available.x * 1.35 and not previews_open and free_y >= 60.0:
		y = maxf(edge, available.y - card_h - 20.0)
	else:
		y = edge + free_y * 0.5
	card.position = Vector2(x, y if is_mobile_sheet else maxf(edge, y))

func _apply_layout_density(density:int) -> void:
	var compact:=density>=1
	var short_window:=density>=2
	var vp := get_viewport_rect().size
	var narrow:=vp.x<430.0
	var wide_desktop:=vp.x>=1360.0 and vp.y>=820.0
	var roomy_short:=short_window and vp.y>=384.0 and not is_instance_valid(campus_button)
	var narrow_card := narrow and not short_window
	var is_mobile_sheet := vp.y > vp.x * 1.35 and vp.x < 460.0 and not previews_open
	var horiz_protagonist := short_window or narrow_card
	content_pad.add_theme_constant_override("margin_left", 5)
	content_pad.add_theme_constant_override("margin_right", 5)
	content_pad.add_theme_constant_override("margin_top", 5)
	content_pad.add_theme_constant_override("margin_bottom", 5)
	content.add_theme_constant_override("separation", (6 if roomy_short else 2) if short_window else 6 if compact else 3 if narrow else 8 if wide_desktop else 6)
	header_box.add_theme_constant_override("separation", 0)
	rule_wrap.visible = not short_window
	rule_wrap.add_theme_constant_override("margin_top", -8 if (compact or narrow) else -10 if wide_desktop else -8)
	rule_wrap.add_theme_constant_override("margin_bottom", 3 if compact else 2 if narrow else 5)
	if is_instance_valid(protagonist_wrap):
		protagonist_wrap.add_theme_constant_override("margin_top", 1 if short_window else 2 if narrow else 4)
	story_action_wrap.add_theme_constant_override("margin_top", 2 if roomy_short else 0 if short_window else 2 if narrow else 5)
	story_action_wrap.add_theme_constant_override("margin_bottom", 0 if (short_window or narrow) else 2)
	eyebrow_row.visible=not short_window
	# Align pixel font sizes with MorningNote's 24-unit grid (12 / 14 / 16 / 24 / 36 / 48 / 60)!
	eyebrow.add_theme_font_size_override("font_size", 16 if wide_desktop else 14)
	eyebrow_campus.add_theme_font_size_override("font_size", 16 if wide_desktop else 14)
	_title_font_var.spacing_glyph = 2 if (short_window or narrow) else 4 if wide_desktop else 3
	title.add_theme_font_size_override("font_size", (24 if roomy_short else 24) if short_window else 36 if (compact or narrow) else 60 if wide_desktop else 48)
	short_rule.visible = short_window and vp.x >= 560.0
	short_subtitle.visible = short_window and vp.x >= 560.0
	var save_hint := _compact_save_hint(save_label.text if is_instance_valid(save_label) else "")
	short_save_note.text = save_hint
	var show_short_save := short_window and vp.x >= 720.0 and not save_hint.is_empty()
	short_spacer.visible = show_short_save
	short_save_note.visible = show_short_save
	rule_row.visible=not short_window
	# Short landscape windows keep every 44px entry, not redundant group copy.
	story_heading_row.visible=not short_window
	story_heading.visible=not short_window
	if is_instance_valid(campus_heading):campus_heading.visible=not short_window
	if detail.text in ["", "不影响主线进度"]:detail.visible=not detail.text.is_empty() and not short_window and not ReleaseContent.story_only()
	story_heading.add_theme_font_size_override("font_size", 16 if wide_desktop else 14)
	if is_instance_valid(campus_heading):campus_heading.add_theme_font_size_override("font_size",14)
	detail.add_theme_font_size_override("font_size",14)
	if is_instance_valid(save_label):
		save_label.visible = not short_window or not CloudSaves.ready_for_play
		save_label.add_theme_font_size_override("font_size", 14)
	if is_instance_valid(footer_rule):
		footer_rule.visible = is_instance_valid(save_label) and save_label.visible and not short_window
	subtitle.visible=not short_window
	subtitle.add_theme_font_size_override("font_size", 16 if wide_desktop else 14 if narrow else 16)
	title_rule.visible=not short_window
	if is_instance_valid(footer_divider):
		footer_divider.visible = not short_window
		footer_divider.custom_minimum_size.y = 4 if wide_desktop else 2 if narrow else 3
	if is_instance_valid(footer_box): footer_box.add_theme_constant_override("separation", (2 if roomy_short else 0) if short_window else 3 if narrow else 4)
	for vr in _footer_vrules:
		if is_instance_valid(vr): vr.custom_minimum_size.y = 14
	for meta in _protagonist_cards:
		var option: Button = meta.button
		option.custom_minimum_size.y = 54 if roomy_short else 44 if short_window else 104 if compact else 60 if narrow else 148 if wide_desktop else 132
		meta.card_box.vertical = not horiz_protagonist
		meta.card_box.alignment = BoxContainer.ALIGNMENT_BEGIN if horiz_protagonist else BoxContainer.ALIGNMENT_CENTER
		meta.card_box.add_theme_constant_override("separation", 6 if short_window else 7 if narrow else 7 if compact else 7)
		meta.visual_stage.add_theme_constant_override("separation", 4 if narrow else 4 if short_window else 10 if wide_desktop else 8)
		meta.margin.add_theme_constant_override("margin_left", 7 if short_window else 8 if (compact or narrow) else 10)
		meta.margin.add_theme_constant_override("margin_right", 7 if short_window else 8 if (compact or narrow) else 10)
		meta.margin.add_theme_constant_override("margin_top", 5 if short_window else 5 if narrow else 16 if compact else 24 if wide_desktop else 22)
		meta.margin.add_theme_constant_override("margin_bottom", 5 if short_window else 5 if narrow else 10 if compact else 10 if wide_desktop else 9)
		meta.portrait_clip.custom_minimum_size = Vector2(32, 38) if roomy_short else Vector2(28, 34) if short_window else Vector2(34, 42) if narrow else Vector2(46, 56) if compact else Vector2(66, 78) if wide_desktop else Vector2(56, 68)
		# Preserve full portrait+grounded-sprite duo on desktop AND mobile portrait;
		# omit only in extreme <=390px-tall short landscape pills where sprite < 34px.
		meta.sprite_stand.visible = not short_window
		meta.sprite_stand.custom_minimum_size = Vector2(26, 38) if narrow else Vector2(38, 52) if compact else Vector2(56, 76) if wide_desktop else Vector2(46, 66)
		meta.caption.add_theme_font_size_override("font_size", 16 if (wide_desktop or not (narrow or short_window)) else 14)
		var seal_sz := Vector2(34, 18) if short_window else Vector2(36, 18) if narrow else Vector2(42, 20) if wide_desktop else Vector2(40, 20)
		meta.seal.custom_minimum_size = seal_sz
		meta.seal.size = seal_sz
		meta.seal.pivot_offset = seal_sz * 0.5
		meta.seal.set_tilt(-4.0 if short_window else -4.5 if narrow else -5.0)
		meta.seal.anchor_top = 0.0; meta.seal.anchor_bottom = 0.0
		meta.seal.offset_top = 5.0 if (short_window or narrow) else 7.0
		meta.seal.offset_bottom = meta.seal.offset_top + seal_sz.y
		meta.seal.offset_right = -5.0 if (short_window or narrow) else -7.0
		meta.seal.offset_left = meta.seal.offset_right - seal_sz.x
		meta.seal.label.add_theme_font_size_override("font_size", 12 if (short_window or narrow) else 14)
		meta.seal.queue_redraw()
	for button: Button in [story_button,flc_button,campus_button,haidian_button,changping_button,preview_button]:
		if is_instance_valid(button):
			if button == story_button:
				button.custom_minimum_size.y = 44 if (short_window or narrow) else 46 if compact else 54 if wide_desktop else 50
				button.add_theme_font_size_override("font_size", 16 if (short_window or narrow) else 20 if wide_desktop else 18)
			else:
				button.custom_minimum_size.y = 44
				button.add_theme_font_size_override("font_size", 16 if wide_desktop else 14)
	for gbutton: Button in [restart_button,manage_button,community_button,account_button]:
		if is_instance_valid(gbutton):
			gbutton.custom_minimum_size.y=44
			gbutton.add_theme_font_size_override("font_size", 14)
	var panel_style: StyleBoxFlat=card.get_theme_stylebox("panel")
	if is_mobile_sheet:
		panel_style.corner_radius_top_left = 8
		panel_style.corner_radius_top_right = 8
		panel_style.corner_radius_bottom_left = 0
		panel_style.corner_radius_bottom_right = 0
	else:
		panel_style.set_corner_radius_all(4)
	panel_style.content_margin_left=14 if roomy_short else 10 if short_window else 16 if compact else 11 if narrow else 23 if wide_desktop else 19
	panel_style.content_margin_right=14 if roomy_short else 10 if short_window else 16 if compact else 11 if narrow else 23 if wide_desktop else 19
	panel_style.content_margin_top=10 if roomy_short else 4 if short_window else 10 if compact else 8 if narrow else 16 if wide_desktop else 13
	panel_style.content_margin_bottom=6 if roomy_short else 4 if short_window else 8 if compact else 10 if is_mobile_sheet else 6 if narrow else 12 if wide_desktop else 10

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
		detail.text = "角色选择暂未保存，请重试。"
		detail.show()
		return
	_open(STORY_SCENE)

func _sync_cloud_controls() -> void:
	if not is_instance_valid(save_label): return
	_sync_protagonist_picker()
	save_label.text=CloudSaves.card_text().replace(" · ", "·")
	short_save_note.text=_compact_save_hint(save_label.text)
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
	if is_instance_valid(flc_button):flc_button.disabled=not CloudSaves.can_enter() or not State.save_compatibility_error.is_empty()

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
