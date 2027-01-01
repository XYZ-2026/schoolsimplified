module.exports = function controller(service) {
  return {
    get: async (req, res) => res.json({ success: true, data: await service.get(req.firebaseProject, req.student.uid) }),
    save: partial => async (req, res) => res.json({ success: true,
      data: await service.save(req.firebaseProject, req.student.uid, req.body, partial) }),
  };
};
