import http.server, threading, subprocess, pathlib, sys
root = pathlib.Path.cwd()
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
handler = lambda *a, **k: Quiet(*a, directory=str(root / 'game'), **k)
server = http.server.ThreadingHTTPServer(('127.0.0.1', 18099), handler)
threading.Thread(target=server.serve_forever, daemon=True).start()
chrome = '/home/ubuntu/.hermes/tools/chromium-1254/chrome-linux64/chrome'
shots = [('1-cover', 'cover'), ('2-cockpit', 'cockpit'), ('3-low', 'low'), ('4-final', 'final')]
for name, q in shots:
    png = root / 'screenshots' / (name + '.png')
    cmd = [chrome, '--headless=new', '--no-sandbox', '--disable-gpu', '--hide-scrollbars',
           '--window-size=1280,720', '--virtual-time-budget=4000',
           '--screenshot=' + str(png), 'http://127.0.0.1:18099/index.html?shot=' + q + '&seed=1']
    r = subprocess.run(cmd, capture_output=True, text=True, timeout=90)
    print(name, r.returncode, png.stat().st_size if png.exists() else 'MISSING')
server.shutdown()
try:
    from PIL import Image
except ImportError:
    print('PIL_MISSING'); sys.exit(0)
for name, q in shots:
    im = Image.open(root / 'screenshots' / (name + '.png')).convert('RGB')
    im.save(root / 'screenshots' / (name + '.jpg'), quality=84)
    print(name + '.jpg', im.size, (root / 'screenshots' / (name + '.jpg')).stat().st_size)
    (root / 'screenshots' / (name + '.png')).unlink()
sheet = Image.new('RGB', (1280, 720), 'white')
for i, (name, q) in enumerate(shots):
    im = Image.open(root / 'screenshots' / (name + '.jpg')).resize((640, 360))
    sheet.paste(im, ((i % 2) * 640, (i // 2) * 360))
sheet.save(root / 'tools' / 'contact-sheet.jpg', quality=86)
print('contact-sheet', (root / 'tools' / 'contact-sheet.jpg').stat().st_size)
