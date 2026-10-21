export function createClassificationController(classificationService) {
  return {
    start(req, res) {
      const job = classificationService.start(req.body ?? {});
      res.status(202).location('/api/classifications/run').json({ ...job, statusUrl: '/api/classifications/run' });
    },
    status(_req, res) {
      res.json(classificationService.status());
    },
    async list(_req, res) {
      res.json(await classificationService.list());
    },
    async get(req, res) {
      res.json(await classificationService.get(req.params.municipalityId));
    },
    async export(_req, res) {
      res.json(await classificationService.exportForApp());
    },
  };
}
