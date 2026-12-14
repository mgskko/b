import { mockApi } from './mockApi'
import { supabaseApi } from './supabaseApi'
import { isMock } from './util'
import type { Api } from './types'

export const api: Api = isMock ? mockApi : supabaseApi
