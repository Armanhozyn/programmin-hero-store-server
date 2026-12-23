export const validate = (schema) => (req, res, next) => {
  const result = schema.safeParse(req.body);
  if (!result.success) {
    return res.status(400).json({
      message: 'Validation failed',
      errors: result.error.issues.map((i) => ({
        field: i.path.join('.'),
        message: i.message,
      })),
    });
  }
  req.body = result.data;
  next();
};

export const validateQuery = (schema) => (req, res, next) => {
  const cleaned = Object.fromEntries(
    Object.entries(req.query).filter(([, value]) => value !== '')
  );
  const result = schema.safeParse(cleaned);
  if (!result.success) {
    return res.status(400).json({
      message: 'Invalid query parameters',
      errors: result.error.issues.map((i) => ({
        field: i.path.join('.'),
        message: i.message,
      })),
    });
  }
  req.validatedQuery = result.data;
  next();
};