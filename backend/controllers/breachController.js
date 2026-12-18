const breachService = require("../services/breachService");

const getBreachRange = async (req, res, next) => {
  try {
    const result = await breachService.fetchBreachRange(req.params.prefix);
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
};

module.exports = {
  getBreachRange,
};
