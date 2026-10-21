export function welcome(_req, res) {
  res.json({ message: 'Kommun-kartan API' });
}

export function health(_req, res) {
  res.json({ status: 'ok' });
}
