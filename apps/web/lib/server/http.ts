import 'server-only'
import { NextResponse } from 'next/server'
import type { z } from 'zod'
import { fail, type ErrorCode } from '@chess/protocol'
import { getSessionUser, type SessionUser } from '../auth/session'

const STATUS: Partial<Record<ErrorCode, number>> = {
  INVALID_PAYLOAD: 400,
  USERNAME_INVALID: 400,
  UNAUTHORIZED: 401,
  NOT_ALLOWED: 403,
  NOT_FOUND: 404,
  GAME_NOT_FOUND: 404,
  USERNAME_TAKEN: 409,
  ONBOARDING_ALREADY_DONE: 409,
  RATE_LIMITED: 429,
  INTERNAL: 500,
}

export function errorResponse(code: ErrorCode, message?: string): NextResponse {
  return NextResponse.json(fail(code, message), { status: STATUS[code] ?? 400 })
}

/** Validate an outgoing body against its protocol schema (catches drift in dev), then send it. */
export function okResponse<S extends z.ZodType>(schema: S, body: z.input<S>, status = 200): NextResponse {
  const parsed = schema.safeParse(body)
  if (!parsed.success) {
    console.error('response failed protocol schema', parsed.error.issues)
    return errorResponse('INTERNAL')
  }
  return NextResponse.json(parsed.data, { status, headers: { 'cache-control': 'no-store' } })
}

export async function readJson<S extends z.ZodType>(req: Request, schema: S): Promise<z.output<S> | null> {
  const raw: unknown = await req.json().catch(() => null)
  const parsed = schema.safeParse(raw)
  return parsed.success ? parsed.data : null
}

export function parseQuery<S extends z.ZodType>(req: Request, schema: S): z.output<S> | null {
  const params = Object.fromEntries(new URL(req.url).searchParams)
  const parsed = schema.safeParse(params)
  return parsed.success ? parsed.data : null
}

type Handler<C> = (req: Request, user: SessionUser, ctx: C) => Promise<Response>

/** Wrap a route handler that needs a signed-in, onboarded-or-not user. */
export function withUser<C>(fn: Handler<C>) {
  return async (req: Request, ctx: C): Promise<Response> => {
    const user = await getSessionUser()
    if (!user) return errorResponse('UNAUTHORIZED')
    try {
      return await fn(req, user, ctx)
    } catch (err) {
      console.error(err)
      return errorResponse('INTERNAL')
    }
  }
}
