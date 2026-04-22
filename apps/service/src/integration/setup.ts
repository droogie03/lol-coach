// Must be imported BEFORE any service module to override DB path
process.env['DB_PATH'] = ':memory:';
process.env['NODE_ENV'] = 'test';
process.env['LOG_LEVEL'] = 'error'; // suppress logs during tests
