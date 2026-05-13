from .klein_angle_selector import KleinAngleSelector

NODE_CLASS_MAPPINGS = {
    "KleinAngleSelector": KleinAngleSelector,
}

NODE_DISPLAY_NAME_MAPPINGS = {
    "KleinAngleSelector": "🎥 B3D Klein Angle Selector",
}

WEB_DIRECTORY = "./web"

__all__ = ["NODE_CLASS_MAPPINGS", "NODE_DISPLAY_NAME_MAPPINGS", "WEB_DIRECTORY"]
