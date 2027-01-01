module.exports = function catalogController(service) {
  const send = handler => async (req, res) => res.json({ success: true, data: await handler(req) });
  return {
    boards: send(() => service.boards()),
    classes: send(req => service.classes(req.params.boardId)),
    streams: send(req => service.streams(req.filters)),
    mediums: send(req => service.mediums(req.filters)),
    subjects: send(req => service.subjects(req.filters)),
    chapters: send(req => service.chapters(req.filters, req.params.chapterId)),
    types: send(() => service.types()),
    resource: send(req => service.resource(req.params.resourceId)),
    resources: async (req, res) => res.json({ success: true, ...await service.resources(req.filters) }),
  };
};
