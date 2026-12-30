"""Writes app/icon.blood from app/icon.ico, as Blood can't embed a file. Run it after changing the icon."""
import base64, pathlib
root = pathlib.Path(__file__).parent.parent
text = base64.b64encode((root / "app/icon.ico").read_bytes()).decode()
(root / "app/icon.blood").write_text(
    "/// Written by build/icon.py from app/icon.ico.\nnamespace paperview\n\n"
    f'pub const ICON_BASE64: str = "{text}"\n')
