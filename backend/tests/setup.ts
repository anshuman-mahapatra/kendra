process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = 'mysql://root:lifeos_dev@localhost:3306/lifeos';
process.env.JWT_ACCESS_SECRET = 'test-access-secret-key-min-32-characters';
process.env.JWT_REFRESH_SECRET = 'test-refresh-secret-key-min-32-characters';
process.env.JOURNAL_ENCRYPTION_KEY =
  '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
