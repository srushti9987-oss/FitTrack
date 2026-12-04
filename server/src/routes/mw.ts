import type { RequestHandler } from "express";
import type { Role } from "../types";

/** Auth middleware handed to every feature router. `user` = valid session; `verified` = also email-verified. */
export interface Mw { user: RequestHandler; verified: RequestHandler; role: (...roles: Role[]) => RequestHandler; }
