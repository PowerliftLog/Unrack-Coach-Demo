import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
export default defineConfig({
  base: './', envDir: false, plugins: [react()],
  define: {
  "__LOCAL_REVIEW__": false,
  "__LOCAL_REVIEW_CONNECTED__": false,
  "__LOCAL_REVIEW_LIVE__": false,
  "import.meta.env.VITE_COACH_EXCEL_NEXT_CYCLE_ENABLED": "\"enabled\"",
  "import.meta.env.VITE_COACH_CYCLE_DRAFTS_ENABLED": "\"enabled\"",
  "import.meta.env.VITE_COACH_EXCEL_BETA_ENABLED": "\"enabled\"",
  "import.meta.env.VITE_COACH_EXCEL_BETA_GATE_EPOCH": "\"1\"",
  "import.meta.env.VITE_COACH_TWO_SCREEN": "\"enabled\"",
  "import.meta.env.VITE_PHASE5_CORRECTION_BACKEND": "\"enabled\"",
  "import.meta.env.VITE_PHASE55_DASHBOARD_READS": "\"enabled\"",
  "import.meta.env.VITE_PHASE55_ASSIGNMENT_LIFECYCLE": "\"enabled\"",
  "import.meta.env.VITE_PHASE55_TEMPLATE_LIBRARY": "\"enabled\"",
  "import.meta.env.VITE_PHASE6_PROGRAM_ARCHIVE": "\"enabled\"",
  "import.meta.env.VITE_P9_29_PWA_PAIRING": "\"disabled\"",
  "import.meta.env.VITE_SUPABASE_URL": "\"https://fake-supabase.unrack.invalid\"",
  "import.meta.env.VITE_SUPABASE_ANON_KEY": "\"fictional-local-review-anon-key\"",
  "import.meta.env.VITE_COACH_API_URL": "\"https://fake-worker.unrack.invalid\""
},
  build: { sourcemap: false },
})
