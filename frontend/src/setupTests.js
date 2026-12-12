import '@testing-library/jest-dom/vitest'
import { afterEach } from 'vitest'
import { cleanup } from '@testing-library/react'

// vitest globals are off, so RTL's auto-cleanup is not registered
afterEach(cleanup)
