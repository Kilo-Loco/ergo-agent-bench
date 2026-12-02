"""Re-render a finished Blender scene at higher resolution without touching the model's files.

  Blender -b SCENE.blend --python render_hires.py -- OUT_DIR [--width 1920] [--height 1080]
                                                     [--samples 64] [--frame N] [--crf LOW]

Opens the saved .blend (read only; nothing is saved back), changes ONLY output size, samples and
video quality, and writes either one still (--frame N) or the full animation to OUT_DIR.
"""
import argparse, os, sys, time
import bpy

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
ap = argparse.ArgumentParser()
ap.add_argument("out_dir")
ap.add_argument("--width", type=int, default=1920)
ap.add_argument("--height", type=int, default=1080)
ap.add_argument("--samples", type=int, default=64)
ap.add_argument("--frame", type=int)
ap.add_argument("--crf", default="HIGH", help="Blender constant_rate_factor: LOSSLESS HIGH MEDIUM ...")
ap.add_argument("--shadow-pool", default="2048", help="EEVEE shadow pool MB (the scene's saved value is too small at 1080p)")
a = ap.parse_args(argv)

os.makedirs(a.out_dir, exist_ok=True)
scene = bpy.context.scene
scene.render.resolution_x, scene.render.resolution_y = a.width, a.height
scene.render.resolution_percentage = 100
if hasattr(scene.eevee, "taa_render_samples"):
    scene.eevee.taa_render_samples = a.samples
if hasattr(scene.eevee, "shadow_pool_size"):
    scene.eevee.shadow_pool_size = a.shadow_pool
t0 = time.time()
if a.frame is not None:
    scene.frame_set(a.frame)
    scene.render.image_settings.file_format = "PNG"
    scene.render.filepath = os.path.join(a.out_dir, f"frame_{a.frame:04d}.png")
    bpy.ops.render.render(write_still=True)
else:
    scene.render.filepath = os.path.join(a.out_dir, "neon_courier_previz_1080p.mp4")
    try:
        scene.render.image_settings.media_type = "VIDEO"
    except Exception:
        pass
    scene.render.image_settings.file_format = "FFMPEG"
    scene.render.ffmpeg.format = "MPEG4"
    scene.render.ffmpeg.codec = "H264"
    scene.render.ffmpeg.constant_rate_factor = a.crf
    scene.render.ffmpeg.ffmpeg_preset = "GOOD"
    scene.render.ffmpeg.audio_codec = "NONE"
    bpy.ops.render.render(animation=True)
print(f"HIRES_DONE {a.width}x{a.height} samples={a.samples} seconds={time.time() - t0:.1f}")
