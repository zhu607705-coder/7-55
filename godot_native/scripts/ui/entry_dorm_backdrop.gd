extends Control
## Fine-pixel Zijingang morning dormitory backdrop for entry.tscn.
## Renders native 640x360 (landscape) and 360x640 (portrait) fine-pixel plates
## through a Sharp-Bilinear (Texel-AA) canvas shader so exact integer viewports
## (1280x720 = 2x) stay bit-sharp while fractional viewports (1440x900, 390x844,
## 844x390) remain crisp with zero 1px/2px NEAREST column wobble.
## Matches web/index.html object-position 1:1 for zero-jump Loading -> Entry handoff.
## Zero per-frame processing; stays completely outside progression/save state.

const TEX_LANDSCAPE: Texture2D = preload("res://assets/native/entry_morning/morning_dorm_landscape.webp")
const TEX_LANDSCAPE_FEMALE: Texture2D = preload("res://assets/native/entry_morning/morning_dorm_landscape_female_patch.png")
const TEX_PORTRAIT: Texture2D = preload("res://assets/native/entry_morning/morning_dorm_portrait.webp")
const TEX_PORTRAIT_FEMALE: Texture2D = preload("res://assets/native/entry_morning/morning_dorm_portrait_female_patch.png")

const LAND_FEMALE_RECT := Rect2(120.0, 124.0, 160.0, 136.0)
const PORT_FEMALE_RECT := Rect2(2.0, 110.0, 150.0, 150.0)

const SHARP_BILINEAR_CODE := """
shader_type canvas_item;

varying vec4 v_tint;

void vertex() {
	v_tint = COLOR;
}

void fragment() {
	vec2 tex_size = vec2(textureSize(TEXTURE, 0));
	vec2 pix = UV * tex_size;
	vec2 seam = floor(pix + 0.5);
	vec2 aa = max(fwidth(pix), vec2(0.0001));
	vec2 clamped = seam + clamp((pix - seam) / aa, -0.5, 0.5);
	vec2 uv = clamp(clamped, vec2(0.5), tex_size - vec2(0.5)) / tex_size;
	COLOR = texture(TEXTURE, uv) * v_tint;
}
"""

class DustOverlay extends Control:
	var use_portrait := false
	var draw_origin := Vector2.ZERO
	var draw_size := Vector2.ZERO
	var scale_factor := 1.0

	func _init() -> void:
		mouse_filter = Control.MOUSE_FILTER_IGNORE
		set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)

	func _hash01(seed_val: int) -> float:
		var x := (seed_val * 1103515245 + 12345) & 0x7fffffff
		return float(x) / 2147483647.0

	func _draw() -> void:
		var vw := size.x
		var vh := size.y
		if vw < 4.0 or vh < 4.0 or draw_size.x < 4.0 or draw_size.y < 4.0:
			return

		# Crisp fine-pixel golden morning dust motes suspended STRICTLY inside
		# the bright open-window sunlit shaft (zero stray bright dots on dark curtains!).
		var px := maxf(2.0, roundf(scale_factor))
		var mote_count := 7 if use_portrait else 9
		for i in mote_count:
			var t := _hash01(7551 + i * 37)
			var s := _hash01(7623 + i * 53)
			var nx: float
			var ny: float
			if use_portrait:
				nx = lerpf(lerpf(0.46, 0.59, s), lerpf(0.38, 0.56, s), t)
				ny = lerpf(0.22, 0.42, t)
			else:
				nx = lerpf(lerpf(0.54, 0.65, s), lerpf(0.48, 0.60, s), t)
				ny = lerpf(0.28, 0.66, t)
			var mp := (draw_origin + Vector2(nx * draw_size.x, ny * draw_size.y)).floor()
			var a := 0.30 + _hash01(7717 + i * 19) * 0.28
			var sz := px
			draw_rect(Rect2(mp, Vector2(sz, sz)), Color(1.0, 0.96, 0.80, a))

		# Whisper-subtle warm shadow grounding the floating Xuan-paper card edge
		# without dimming the sunlit window, sleeping protagonist, or 4-seat desk.
		if not use_portrait:
			var vx0 := vw * 0.68
			draw_polygon(
				PackedVector2Array([Vector2(vx0, 0.0), Vector2(vw, 0.0), Vector2(vw, vh), Vector2(vx0, vh)]),
				PackedColorArray([
					Color(0.08, 0.09, 0.13, 0.0),
					Color(0.06, 0.07, 0.11, 0.14),
					Color(0.06, 0.07, 0.11, 0.18),
					Color(0.08, 0.09, 0.13, 0.0),
				])
			)
		else:
			var vy0 := vh * 0.50
			draw_polygon(
				PackedVector2Array([Vector2(0.0, vy0), Vector2(vw, vy0), Vector2(vw, vh), Vector2(0.0, vh)]),
				PackedColorArray([
					Color(0.08, 0.09, 0.13, 0.0),
					Color(0.08, 0.09, 0.13, 0.0),
					Color(0.06, 0.07, 0.11, 0.16),
					Color(0.06, 0.07, 0.11, 0.16),
				])
			)

var _protagonist_variant := "male"
var _bg_fill: ColorRect
var _base_art: TextureRect
var _female_patch: TextureRect
var _dust_overlay: DustOverlay
var _sharp_material: ShaderMaterial

func _ready() -> void:
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	clip_contents = true
	set_process(false)

	var shader := Shader.new()
	shader.code = SHARP_BILINEAR_CODE
	_sharp_material = ShaderMaterial.new()
	_sharp_material.shader = shader

	_bg_fill = ColorRect.new()
	_bg_fill.color = Color("202B35")
	_bg_fill.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_bg_fill.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	add_child(_bg_fill)

	_base_art = TextureRect.new()
	_base_art.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_base_art.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	_base_art.stretch_mode = TextureRect.STRETCH_SCALE
	_base_art.texture_filter = CanvasItem.TEXTURE_FILTER_LINEAR
	_base_art.texture_repeat = CanvasItem.TEXTURE_REPEAT_DISABLED
	_base_art.material = _sharp_material
	add_child(_base_art)

	_female_patch = TextureRect.new()
	_female_patch.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_female_patch.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	_female_patch.stretch_mode = TextureRect.STRETCH_SCALE
	_female_patch.texture_filter = CanvasItem.TEXTURE_FILTER_LINEAR
	_female_patch.texture_repeat = CanvasItem.TEXTURE_REPEAT_DISABLED
	_female_patch.material = _sharp_material
	_female_patch.visible = false
	add_child(_female_patch)

	_dust_overlay = DustOverlay.new()
	add_child(_dust_overlay)

	resized.connect(_sync_layout)
	_sync_layout()

func set_protagonist_variant(variant: String) -> void:
	var normalized := "female" if variant == "female" else "male"
	if _protagonist_variant == normalized:
		return
	_protagonist_variant = normalized
	_sync_layout()

func _sync_layout() -> void:
	if not is_instance_valid(_base_art):
		return
	var vw := size.x
	var vh := size.y
	if vw < 4.0 or vh < 4.0:
		return

	var aspect := vw / vh
	var use_portrait := aspect < 0.85
	var base_tex := TEX_PORTRAIT if use_portrait else TEX_LANDSCAPE
	if base_tex == null:
		return

	var tex_sz := base_tex.get_size()
	var scale_f := maxf(vw / tex_sz.x, vh / tex_sz.y)
	var draw_sz := tex_sz * scale_f

	# Exact 1:1 framing lock with web/index.html object-position so Loading -> Entry
	# transitions with 0.0px background jump on desktop AND mobile portrait!
	var anchor_x := 0.5
	var anchor_y := 0.5
	if use_portrait:
		anchor_x = 0.08
		anchor_y = 0.50
	elif aspect > 1.85 and vh <= 460.0:
		anchor_x = 0.48
		anchor_y = 0.76
	elif aspect < 1.70:
		anchor_x = 0.85
		anchor_y = 0.50

	var origin := Vector2(
		(vw - draw_sz.x) * anchor_x,
		(vh - draw_sz.y) * anchor_y
	).round()

	_base_art.texture = base_tex
	_base_art.position = origin
	_base_art.size = draw_sz

	if _protagonist_variant == "female":
		var patch_tex := TEX_PORTRAIT_FEMALE if use_portrait else TEX_LANDSCAPE_FEMALE
		var src_rect := PORT_FEMALE_RECT if use_portrait else LAND_FEMALE_RECT
		_female_patch.texture = patch_tex
		_female_patch.position = origin + src_rect.position * scale_f
		_female_patch.size = src_rect.size * scale_f
		_female_patch.visible = patch_tex != null
	else:
		_female_patch.visible = false

	_dust_overlay.use_portrait = use_portrait
	_dust_overlay.draw_origin = origin
	_dust_overlay.draw_size = draw_sz
	_dust_overlay.scale_factor = scale_f
	_dust_overlay.queue_redraw()
