export function createClassificationController(classificationService) {
  return {
    async app(_req, res) {
      res.json(await classificationService.forApp());
    },
  };
}
