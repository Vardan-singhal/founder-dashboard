// Registers all mock routes and exposes the engine entry points.
import './handlers.core';
import './handlers.ops';
import './handlers.departments';
export { mockRequest, resetDb, loadDb, executeRoute, ApiError } from './engine';
