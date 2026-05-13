import json

AZIMUTHS = [
    "front view",
    "front-right quarter view",
    "right side view",
    "back-right quarter view",
    "back view",
    "back-left quarter view",
    "left side view",
    "front-left quarter view",
]

ELEVATIONS = [
    "low-angle",
    "mid-low",
    "eye-level",
    "mid-angle",
    "high-mid",
    "high-angle",
    "steep-mid",
    "steep-angle",
    "overhead",
]

DISTANCES = [
    "close-up",
    "medium shot",
    "wide shot",
]


def _build_camera_angles():
    angles = []
    for az in AZIMUTHS:
        for el in ELEVATIONS:
            for dist in DISTANCES:
                angles.append(f"<sks> {az} {el} shot {dist}")
    return angles


CAMERA_ANGLES = _build_camera_angles()
DEFAULT_ANGLE = "<sks> front view eye-level shot close-up"


class KleinAngleSelector:
    @classmethod
    def INPUT_TYPES(cls):
        return {
            "required": {
                "selected_indices": ("STRING", {
                    "default": "[]",
                    "multiline": False,
                }),
            },
        }

    RETURN_TYPES = ("STRING",)
    RETURN_NAMES = ("selected_angles",)
    OUTPUT_IS_LIST = (True,)
    FUNCTION = "execute"
    CATEGORY = "flux2/camera"

    def execute(self, selected_indices="[]"):
        try:
            indices = json.loads(selected_indices)
            if not isinstance(indices, list):
                indices = []
        except Exception:
            indices = []

        result = []
        seen = set()
        for idx in indices:
            if isinstance(idx, int) and 0 <= idx < len(CAMERA_ANGLES) and idx not in seen:
                seen.add(idx)
                result.append(CAMERA_ANGLES[idx])

        if not result:
            result = [DEFAULT_ANGLE]
        return (result,)
