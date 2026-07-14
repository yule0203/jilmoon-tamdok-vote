import QRCode from 'qrcode';
import { networkInterfaces } from 'os';

const nets = networkInterfaces();
let ip = 'localhost';

for (const name of Object.keys(nets)) {
  for (const net of nets[name]) {
    if (net.family === 'IPv4' && !net.internal) {
      ip = net.address;
      break;
    }
  }
  if (ip !== 'localhost') break;
}

const url = `http://${ip}:5173`;

QRCode.toString(url, { type: 'terminal' }, (err, qr) => {
  if (err) throw err;
  console.log('QR Code for mobile access:');
  console.log(qr);
  console.log(`URL: ${url}`);
});

// Also save as PNG file
QRCode.toFile('qr-code.png', url, (err) => {
  if (err) throw err;
  console.log('QR code saved as qr-code.png');
});