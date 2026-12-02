"""Creates the upload fixtures used by e2e.py (run from this folder)."""
from PIL import Image
Image.new('RGBA', (240, 64), (30, 58, 138, 255)).save('logo.png')
Image.new('RGBA', (64, 32), (30, 58, 138, 255)).save('fav_bad.png')
open('big.png', 'wb').write(b'\x89PNG' + b'0' * (10 * 1024 * 1024))
open('virus.exe', 'wb').write(b'MZ' * 10)
