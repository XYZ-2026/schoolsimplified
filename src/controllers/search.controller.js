module.exports = function searchController(service) {
  return {
    search: async (req, res) => res.json({ success: true, ...await service.search(req.filters) }),
    suggestions: async (req, res) => res.json({ success: true, data: await service.suggestions(req.filters) }),
  };
};
