export function createClassificationController(classificationService) {
  return {
    async list(_req, res) {
      res.json(await classificationService.list());
    },
    async get(req, res) {
      res.json(await classificationService.get(req.params.municipalityId));
    },
    async app(_req, res) {
      res.json(await classificationService.forApp());
    },
  };
}
