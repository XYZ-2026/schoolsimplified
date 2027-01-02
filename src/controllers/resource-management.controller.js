module.exports = function managementController(service) {
  return {
    list: async (req, res) => res.json({ success: true, ...await service.list(req.filters) }),
    get: async (req, res) => res.json({ success: true, data: await service.get(req.params.id) }),
    write: action => async (req, res) => {
      if (!req.is("application/json") && (!action || req.headers["transfer-encoding"] || Number(req.headers["content-length"]))) {
        return res.status(415).json({ success: false, error: { code: "JSON_REQUIRED", message: "Use application/json." } });
      }
      const data = await service.write(req.params.id, req.body ?? {}, action);
      res.status(req.params.id ? 200 : 201).json({ success: true, data });
    },
  };
};
