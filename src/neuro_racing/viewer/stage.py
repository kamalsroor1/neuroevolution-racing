"""Window, lighting, shadows and camera shared by every view.

Author: Kamal Sroor (https://github.com/kamalsroor1)
"""

from __future__ import annotations

import sys
from dataclasses import dataclass

import numpy as np
from direct.showbase.ShowBase import ShowBase
from panda3d.core import (
    AntialiasAttrib,
    BitMask32,
    CardMaker,
    ClockObject,
    DirectionalLight,
    NodePath,
    PerspectiveLens,
    SamplerState,
    Shader,
    Texture,
    TransparencyAttrib,
    loadPrcFileData,
)
from PIL import Image

from .meshes import Mesh, rgb

VERTEX = """#version 150
uniform mat4 p3d_ModelViewProjectionMatrix, p3d_ModelViewMatrix;
uniform mat3 p3d_NormalMatrix;
uniform struct p3d_LightSourceParameters {
  vec4 color; vec4 position; sampler2DShadow shadowMap; mat4 shadowViewMatrix;
} p3d_LightSource[1];
in vec4 p3d_Vertex, p3d_Color;
in vec3 p3d_Normal;
in vec2 p3d_MultiTexCoord0;
out vec3 eye, normal;
out vec4 color, shadow;
out vec2 uv;
void main() {
  vec4 view = p3d_ModelViewMatrix * p3d_Vertex;
  gl_Position = p3d_ModelViewProjectionMatrix * p3d_Vertex;
  eye = view.xyz; normal = p3d_NormalMatrix * p3d_Normal;
  color = p3d_Color; uv = p3d_MultiTexCoord0;
  shadow = p3d_LightSource[0].shadowViewMatrix * view;
}"""

FRAGMENT = """#version 150
uniform struct p3d_LightSourceParameters {
  vec4 color; vec4 position; sampler2DShadow shadowMap; mat4 shadowViewMatrix;
} p3d_LightSource[1];
uniform sampler2D p3d_Texture0;
uniform vec4 p3d_ColorScale;
uniform vec3 upward, sky, bounce, haze;
uniform float density, gloss, unlit;
in vec3 eye, normal;
in vec4 color, shadow;
in vec2 uv;
out vec4 result;
vec3 linear(vec3 c) { return pow(c, vec3(2.2)); }
void main() {
  vec4 base = color * texture(p3d_Texture0, uv) * p3d_ColorScale;
  vec3 paint = linear(base.rgb), lit = paint;
  if (unlit < 0.5) {
    vec3 n = normalize(normal), l = normalize(p3d_LightSource[0].position.xyz);
    vec3 v = normalize(-eye);
    float shade = 0.0;
    vec3 at = shadow.xyz / shadow.w;
    if (at.x > 0.0 && at.x < 1.0 && at.y > 0.0 && at.y < 1.0) {
      vec2 texel = 1.0 / vec2(textureSize(p3d_LightSource[0].shadowMap, 0));
      for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++)
        shade += texture(p3d_LightSource[0].shadowMap, at + vec3(vec2(x, y) * texel, -0.0012)) / 9.0;
    } else shade = 1.0;
    float sun = max(dot(n, l), 0.0) * shade;
    vec3 ambient = mix(bounce, sky, dot(n, normalize(upward)) * 0.5 + 0.5);
    lit = paint * (ambient + p3d_LightSource[0].color.rgb * sun);
    float spark = pow(max(dot(n, normalize(l + v)), 0.0), 60.0) * shade;
    float rim = pow(1.0 - max(dot(n, v), 0.0), 4.0);
    lit += gloss * (p3d_LightSource[0].color.rgb * spark * 0.5 + sky * rim * 0.45);
    lit = mix(linear(haze), lit, exp(-pow(length(eye) * density, 2.0)));
    lit = lit * (2.51 * lit + 0.03) / (lit * (2.43 * lit + 0.59) + 0.14) * 1.12;
  }
  result = vec4(pow(clamp(lit, 0.0, 1.0), vec3(1.0 / 2.2)), base.a);
}"""


@dataclass(frozen=True)
class Mood:
    """Lighting for a scene."""

    sky: str
    horizon: str
    sun: str
    power: float
    fill: float
    direction: tuple[float, float, float]
    density: float = 0.0009


MOODS = {
    "day": Mood("#4f9be0", "#d3e6f4", "#fff0d2", 1.75, 0.36, (-0.55, -0.45, 1.0)),
    "evening": Mood("#5b6fae", "#ffc79a", "#ffbe85", 1.9, 0.36, (-0.95, -0.4, 0.75)),
    "night": Mood("#0b1024", "#27304f", "#aebfff", 0.7, 0.42, (-0.4, -0.3, 1.0), 0.0014),
    "snow": Mood("#6fa6da", "#e8f0f8", "#fff8ea", 1.25, 0.36, (-0.5, -0.35, 1.0)),
    "indoor": Mood("#23272e", "#3a4049", "#ffeccc", 1.35, 0.42, (0.25, -0.25, 1.0), 0.003),
}


class Stage(ShowBase):
    """A window split into a 3D view and a side panel."""

    PANEL = 440

    def __init__(self, title: str, size: tuple[int, int] = (1600, 900), offscreen: bool = False):
        for line in (
            f"window-title {title}", f"win-size {size[0]} {size[1]}", "framebuffer-multisample 1",
            "multisamples 4", "sync-video 1", "gl-version 3 2", "audio-library-name null",
            "textures-power-2 none", "notify-level-device error",
        ):  # fmt: skip
            loadPrcFileData("", line)
        if offscreen and sys.platform.startswith("linux"):
            loadPrcFileData("", "load-display p3headlessgl")
        super().__init__(windowType="offscreen" if offscreen else "onscreen")
        self.disableMouse()
        self.size = size
        self.render.setShader(Shader.make(Shader.SL_GLSL, VERTEX, FRAGMENT))
        self.render.setAntialias(AntialiasAttrib.MMultisample)
        self.render.setShaderInputs(gloss=0.0, unlit=0.0)
        white = Texture("white")
        white.setup2dTexture(1, 1, Texture.TUnsignedByte, Texture.FRgb)
        white.setRamImage(b"\xff\xff\xff")
        self.render.setTexture(white)

        view = self.camNode.getDisplayRegion(0)
        view.setDimensions(0, 1 - self.PANEL / size[0], 0, 1)
        self.lens = PerspectiveLens()
        self.lens.setNearFar(0.5, 1500)
        self.camNode.setLens(self.lens)
        self._fit_lens()
        self.accept("aspectRatioChanged", self._fit_lens)

        light = DirectionalLight("sun")
        light.setShadowCaster(True, 4096, 4096)
        self.sun = self.render.attachNewNode(light)
        self.render.setLight(self.sun)
        self.scenery: NodePath | None = None
        self._panel = self._make_panel()
        self.focus = np.zeros(3)  # what the camera looks at
        self.orbit = np.array([0.0, 45.0, 60.0])  # azimuth, elevation, distance
        self._shown = np.append(self.orbit, self.focus)
        self._drag: tuple[float, float] | None = None
        if self.mouseWatcherNode:
            self.accept("mouse1", self._drag_start)
            self.accept("mouse1-up", self._drag_stop)
            self.accept("wheel_up", self._zoom, [0.9])
            self.accept("wheel_down", self._zoom, [1.1])

    # ----- Scene -----

    def set_mood(self, name: str, shadow_size: float) -> None:
        """Choose the lighting and the size of the area that receives shadows."""
        mood = MOODS[name]
        sun = np.array(mood.direction) / np.linalg.norm(mood.direction)
        self.setBackgroundColor(*rgb(mood.horizon))
        self.sun.node().setColor((*(rgb(mood.sun) * mood.power), 1))
        self.sun.setPos(*(sun * shadow_size * 1.6))
        self.sun.lookAt(0, 0, 0)
        lens = self.sun.node().getLens()
        lens.setFilmSize(shadow_size * 2, shadow_size * 2)
        lens.setNearFar(1, shadow_size * 3.4)
        self.render.setShaderInputs(
            sky=((rgb(mood.sky) * 0.35 + 0.65) * mood.fill).tolist(),
            bounce=((rgb(mood.horizon) + rgb("#7d6f5c")) * mood.fill * 0.35).tolist(),
            haze=rgb(mood.horizon).tolist(),
            density=mood.density,
        )

    def clear_scenery(self) -> NodePath:
        """Drop the current scenery and return an empty parent for the next one."""
        if self.scenery:
            self.scenery.removeNode()
        self.scenery = self.render.attachNewNode("scenery")
        return self.scenery

    def attach(self, mesh: Mesh, parent: NodePath, unlit=False, gloss=0.0) -> NodePath:
        """Attach a baked mesh."""
        node = parent.attachNewNode(mesh.node("mesh"))
        node.setShaderInputs(unlit=float(unlit), gloss=gloss)
        return node

    def decal(self, image: Image.Image, length: float, width: float, parent: NodePath, z=0.0) -> NodePath:
        """A flat textured rectangle lying on the ground, centred on its own origin."""
        card = CardMaker("decal")
        card.setFrame(-length / 2, length / 2, -width / 2, width / 2)
        card.setHasNormals(True)
        node = parent.attachNewNode(card.generate())
        node.setP(-90)
        node.setZ(z)
        node.flattenLight()
        node.setTexture(self.to_texture(image, mipmaps=True), 1)
        node.hide(BitMask32.bit(5))
        return node

    @staticmethod
    def to_texture(image: Image.Image, texture: Texture | None = None, mipmaps=False) -> Texture:
        """Upload a Pillow image."""
        texture = texture or Texture("image")
        alpha = image.mode == "RGBA"
        pixels = np.asarray(image)[::-1, :, [2, 1, 0, 3] if alpha else [2, 1, 0]]
        if texture.getXSize() != image.width or texture.getYSize() != image.height:
            kind = Texture.FRgba if alpha else Texture.FRgb
            texture.setup2dTexture(image.width, image.height, Texture.TUnsignedByte, kind)
            texture.setWrapU(SamplerState.WMClamp)
            texture.setWrapV(SamplerState.WMClamp)
            if mipmaps:
                texture.setMinfilter(SamplerState.FTLinearMipmapLinear)
                texture.setAnisotropicDegree(8)
        texture.setRamImage(pixels.tobytes())
        return texture

    @staticmethod
    def make_ghost(node: NodePath, alpha: float) -> None:
        """Draw a node as a translucent ghost that does not hide what is behind it."""
        node.setTransparency(TransparencyAttrib.MAlpha)
        node.setAlphaScale(alpha)
        node.setDepthWrite(False)
        node.setBin("fixed", 10)

    # ----- Side panel -----

    def _make_panel(self) -> NodePath:
        card = CardMaker("panel")
        card.setFrame(0, 1, -1, 0)
        node = self.pixel2d.attachNewNode(card.generate())
        width, height = self.size
        node.setPos(width - self.PANEL, 0, 0)
        node.setScale(self.PANEL, 1, height)
        self._panel_texture = Texture("panel")
        return node

    def show_panel(self, image: Image.Image) -> None:
        """Replace the side panel's picture."""
        self.to_texture(image, self._panel_texture)
        self._panel.setTexture(self._panel_texture, 1)

    # ----- Camera -----

    def _fit_lens(self) -> None:
        width, height = self.win.getXSize() or self.size[0], self.win.getYSize() or self.size[1]
        self.lens.setAspectRatio((1 - self.PANEL / self.size[0]) * width / height)
        self.lens.setFov(46)

    def _drag_start(self) -> None:
        if self.mouseWatcherNode.hasMouse():
            self._drag = tuple(self.mouseWatcherNode.getMouse())

    def _drag_stop(self) -> None:
        self._drag = None

    def _zoom(self, factor: float) -> None:
        self.orbit[2] = np.clip(self.orbit[2] * factor, 5, 400)

    def aim(self, ease: float = 1.0) -> None:
        """Move the camera towards its goal. ``ease=1`` jumps straight there."""
        if self._drag and self.mouseWatcherNode.hasMouse():
            x, y = self.mouseWatcherNode.getMouse()
            self.orbit[0] -= (x - self._drag[0]) * 120
            self.orbit[1] = np.clip(self.orbit[1] - (y - self._drag[1]) * 60, 8, 89)
            self._drag = (x, y)
        goal = np.append(self.orbit, self.focus)
        delta = goal - self._shown
        delta[0] = (delta[0] + 180) % 360 - 180
        self._shown = self._shown + delta * ease
        azimuth, elevation = np.radians(self._shown[:2])
        out = np.array([
            -np.sin(azimuth) * np.cos(elevation), -np.cos(azimuth) * np.cos(elevation), np.sin(elevation)
        ])  # fmt: skip
        self.camera.setPos(*(self._shown[3:] + out * self._shown[2]))
        self.camera.lookAt(*self._shown[3:])
        up = self.cam.getRelativeVector(self.render, (0, 0, 1))
        self.render.setShaderInput("upward", up)

    # ----- Frames -----

    def capture(self) -> Image.Image:
        """Render one frame and return it as an image."""
        self.graphicsEngine.renderFrame()
        shot = self.win.getScreenshot()
        size = shot.getXSize(), shot.getYSize()
        pixels = bytes(shot.getRamImageAs("RGB"))
        return Image.frombytes("RGB", size, pixels).transpose(Image.Transpose.FLIP_TOP_BOTTOM)

    @staticmethod
    def frame_time() -> float:
        """Seconds since the last frame, limited so a stall never causes a jump."""
        return min(ClockObject.getGlobalClock().getDt(), 0.05)
