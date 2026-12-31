"""Interactive local folder chooser for the T3 Connect Ascent task."""
import os
from pathlib import Path
import sys

import jatt_ascent
import jatt_runtime


def choose(current):
    try:
        import gi
        gi.require_version('Gtk', '3.0')
        from gi.repository import Gtk
        desktop = Gtk.init_check()[0]
    except (ImportError, ValueError, RuntimeError):
        desktop = False
    if not desktop:
        try:
            return input('Ascent game folder (blank cancels): ').strip()
        except (EOFError, KeyboardInterrupt):
            return None
    picker = Gtk.FileChooserNative.new('Select the Ascent game folder', None,
                                       Gtk.FileChooserAction.SELECT_FOLDER, 'Verify and connect', 'Cancel')
    try:
        picker.set_local_only(True)
        if current.is_dir():
            picker.set_current_folder(str(current))
        if picker.run() == Gtk.ResponseType.ACCEPT:
            return picker.get_filename()
    finally:
        picker.destroy()


def main():
    print('Ascent:', jatt_ascent.connect(), flush=True)
    if os.environ.get('JATT_ASCENT_ROOT'):
        print('JATT_ASCENT_ROOT controls the active folder. Unset it to use a saved choice.')
    folder = choose(jatt_ascent.ascent_root())
    if not folder:
        print('Ascent connection unchanged.')
        return 0
    try:
        status = jatt_ascent.connect(Path(folder).expanduser())
    except (OSError, RuntimeError, ValueError):
        print('Cannot read or save the folder. Check local permissions. Previous choice kept.')
        return 1
    if status != 'ready':
        print('Folder missing or incompatible. Select the game root with models and Three.js. Previous choice kept.')
        return 1
    print('Ascent verified and saved locally.')
    root = jatt_runtime.content_root(Path(__file__).resolve().parents[1])
    _, packs = jatt_runtime.resolve(root)
    if packs.get('player'):
        print('Skyport player:', packs['player'], '· Tower:', packs.get('tower', 'standard deck'))
    else:
        print('Skyport controls: no verified player pack. Configure JATT_SKYPORT_CONTENT for shared flight.')
    print('Choose JATT to launch. If already running, use Restart JATT when jobs and sessions are finished.')
    return 0


if __name__ == '__main__':
    sys.exit(main())
