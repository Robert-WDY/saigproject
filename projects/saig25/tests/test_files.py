import json, unittest
from pathlib import Path
from PIL import Image, ImageChops
root=Path(__file__).resolve().parents[1]/'frontend'

class Files(unittest.TestCase):
    def test_pair(self):
        a,b=[root/f'sceneC0{i}.jpg' for i in (3,4)]
        self.assertNotEqual(a.read_bytes(), b.read_bytes())
        with Image.open(a) as first, Image.open(b) as second:
            self.assertIsNone(ImageChops.difference(first.convert('RGB'),second.convert('RGB')).getbbox())

    def test_library(self):
        self.assertEqual(len(list(root.glob('scene*.*')))-1,32)
        rows=json.loads((root/'samples/manifest.json').read_text('utf8'))['items']
        self.assertEqual(len(rows),20)
        for row in rows:
            self.assertTrue((root/'samples'/row['file']).is_file())
