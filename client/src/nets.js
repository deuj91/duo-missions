/* where an invitation can be sent */
const G = {
  bubble: 'M4 5h16v11H9l-5 4z',
  dots: 'M4 5h16v11H9l-5 4zM8.5 10.5h.01M12 10.5h.01M15.5 10.5h.01',
  camera: 'M4 8h3l2-3h6l2 3h3v11H4zM12 16.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z',
  spark: 'M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M18 6l-2.5 2.5M8.5 15.5 6 18',
  note: 'M9 18V6l10-2v12M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM19 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0z',
  send: 'M4 12 20 4l-6 16-3-7z',
  sms: 'M5 4h14v12H8l-3 3zM8 9h8M8 12h5',
  mail: 'M3 6h18v12H3zM3 7l9 6 9-6',
};
export const NETS = (url, text) => [
  { id: 'wa', label: 'WhatsApp', g: G.bubble, c: '#1fa463', href: `https://wa.me/?text=${encodeURIComponent(text)}` },
  { id: 'ms', label: 'Messenger', g: G.dots, c: '#4e6cff', href: `fb-messenger://share/?link=${encodeURIComponent(url)}` },
  { id: 'ig', label: 'Instagram', g: G.camera, c: '#d9468c', href: 'instagram://direct-inbox', copy: true },
  { id: 'sc', label: 'Snapchat', g: G.spark, c: '#d4b400', href: 'snapchat://', copy: true },
  { id: 'tt', label: 'TikTok', g: G.note, c: '#2a2f45', href: 'snssdk1233://', copy: true },
  { id: 'tg', label: 'Telegram', g: G.send, c: '#2a8fd1', href: `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text.replace(url, '').trim())}` },
  { id: 'sms', label: 'SMS', g: G.sms, c: '#7a5cff', href: `sms:&body=${encodeURIComponent(text)}` },
  { id: 'mail', label: 'E-mail', g: G.mail, c: '#e2694a', href: `mailto:?subject=${encodeURIComponent('Rejoins-moi sur Balisou 💌')}&body=${encodeURIComponent(text)}` },
];
