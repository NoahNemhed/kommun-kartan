import { startedCrawlView } from '../views/crawlView.js';

export function createCrawlController(crawlService) {
  return {
    config(_req, res) {
      res.json(crawlService.getConfig());
    },
    async start(req, res) {
      const job = await crawlService.start(req.body ?? {});
      const response = startedCrawlView(job);
      res.status(202).location(response.statusUrl).json(response);
    },
    async list(_req, res) {
      res.json(await crawlService.list());
    },
    async get(req, res) {
      res.json(await crawlService.get(req.params.id));
    },
    async results(req, res) {
      res.json(await crawlService.results(req.params.id));
    },
    async coverage(req, res) {
      res.json(await crawlService.coverage(req.params.id));
    },
    async pdfs(req, res) {
      res.json(await crawlService.pdfs(req.params.id));
    },
    async documents(req, res) {
      res.json(await crawlService.documents(req.params.id));
    },
    async download(req, res, next) {
      const { filename, document } = await crawlService.documentFile(req.params.id, req.params.documentId);
      res.set('X-Content-Type-Options', 'nosniff');
      res.download(filename, document.filename, (error) => { if (error) next(error); });
    },
  };
}
