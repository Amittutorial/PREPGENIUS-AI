export const openApiSpec = {
  openapi: '3.0.3',
  info: {
    title: 'PrepGenius AI Backend API',
    version: '1.0.0',
    description:
      'Production-ready REST API for PrepGenius AI powered by Supabase PostgreSQL (RLS), Supabase Auth, Supabase Storage, MuPDF + Tesseract OCR, Google Gemini AI, and PDF/DOCX exports.',
  },
  servers: [{ url: '/api/v1', description: 'PrepGenius AI API v1' }],
  components: {
    securitySchemes: {
      bearerAuth: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
        description: 'Supabase Auth JWT access token',
      },
    },
  },
  security: [{ bearerAuth: [] }],
  paths: {
    '/health': { get: { tags: ['System'], security: [], summary: 'Health & configuration status', responses: { '200': { description: 'Healthy' } } } },
    '/auth/providers': { get: { tags: ['Auth'], security: [], summary: 'Check configured auth & AI providers', responses: { '200': { description: 'OK' } } } },
    '/auth/register': { post: { tags: ['Auth'], security: [], summary: 'Register new user via Supabase Auth', responses: { '201': { description: 'Registered' } } } },
    '/auth/login': { post: { tags: ['Auth'], security: [], summary: 'Login with email and password', responses: { '200': { description: 'Signed in' } } } },
    '/auth/refresh': { post: { tags: ['Auth'], security: [], summary: 'Refresh Supabase Auth session', responses: { '200': { description: 'Refreshed' } } } },
    '/auth/logout': { post: { tags: ['Auth'], summary: 'Sign out current session', responses: { '200': { description: 'Signed out' } } } },
    '/auth/me': { get: { tags: ['Auth'], summary: 'Get authenticated user & profile', responses: { '200': { description: 'OK' } } } },
    '/auth/profile': { patch: { tags: ['Auth'], summary: 'Update profile fields', responses: { '200': { description: 'Updated' } } } },
    '/auth/forgot-password': { post: { tags: ['Auth'], security: [], summary: 'Send password reset email via Supabase', responses: { '200': { description: 'OK' } } } },
    '/auth/reset-password': { post: { tags: ['Auth'], summary: 'Update password with recovery token', responses: { '200': { description: 'Updated' } } } },
    '/auth/google': { get: { tags: ['Auth'], security: [], summary: 'Get or redirect to Google OAuth via Supabase', responses: { '200': { description: 'OAuth URL' } } } },

    '/documents/upload': { post: { tags: ['Documents'], summary: 'Upload up to 10 PDFs to private Storage & run text/OCR extraction', responses: { '201': { description: 'Uploaded' } } } },
    '/documents': { get: { tags: ['Documents'], summary: 'List authenticated user documents', responses: { '200': { description: 'OK' } } } },
    '/documents/{id}': {
      get: { tags: ['Documents'], summary: 'Get document metadata, page summaries & signed URL', responses: { '200': { description: 'OK' } } },
      patch: { tags: ['Documents'], summary: 'Rename document or update subject', responses: { '200': { description: 'Updated' } } },
      delete: { tags: ['Documents'], summary: 'Delete document from Storage and PostgreSQL', responses: { '200': { description: 'Deleted' } } },
    },
    '/documents/{id}/preview': { get: { tags: ['Documents'], summary: 'Generate temporary signed preview URL', responses: { '200': { description: 'OK' } } } },

    '/analysis': {
      get: { tags: ['Analysis'], summary: 'List all analysis sessions', responses: { '200': { description: 'OK' } } },
      post: { tags: ['Analysis'], summary: 'Start single or multi-PDF Gemini analysis', responses: { '202': { description: 'Queued' } } },
    },
    '/analysis/structure': { get: { tags: ['Analysis'], summary: 'List extracted chapters and topics', responses: { '200': { description: 'OK' } } } },
    '/analysis/{documentId}': {
      post: { tags: ['Analysis'], summary: 'Start Gemini analysis for a document', responses: { '202': { description: 'Queued' } } },
      get: { tags: ['Analysis'], summary: 'Get analysis results, chapters & topics', responses: { '200': { description: 'OK' } } },
    },
    '/analysis/{documentId}/status': { get: { tags: ['Analysis'], summary: 'Poll chunked analysis progress & page coverage', responses: { '200': { description: 'OK' } } } },

    '/mcq/generate': { post: { tags: ['MCQ'], summary: 'Generate 10-100 validated MCQs via Gemini', responses: { '202': { description: 'Queued' } } } },
    '/mcq/sets': { get: { tags: ['MCQ'], summary: 'List MCQ sets', responses: { '200': { description: 'OK' } } } },
    '/mcq/sets/{id}': { get: { tags: ['MCQ'], summary: 'Get MCQ set and questions', responses: { '200': { description: 'OK' } } } },
    '/mcq/questions/{id}': { patch: { tags: ['MCQ'], summary: 'Edit an MCQ question', responses: { '200': { description: 'Updated' } } } },
    '/mcq/questions/{id}/regenerate': { post: { tags: ['MCQ'], summary: 'Regenerate one MCQ question via Gemini', responses: { '200': { description: 'Regenerated' } } } },
    '/mcq/questions/{id}/save': { post: { tags: ['MCQ'], summary: 'Bookmark or unbookmark a question', responses: { '200': { description: 'Toggled' } } } },
    '/mcq/saved': { get: { tags: ['MCQ'], summary: 'List saved questions', responses: { '200': { description: 'OK' } } } },

    '/practice/start': { post: { tags: ['Practice'], summary: 'Start a timed practice session', responses: { '201': { description: 'Started' } } } },
    '/practice': { get: { tags: ['Practice'], summary: 'List practice & exam attempts', responses: { '200': { description: 'OK' } } } },
    '/practice/{id}': { get: { tags: ['Practice'], summary: 'Get practice session (answers hidden while active)', responses: { '200': { description: 'OK' } } } },
    '/practice/{id}/answers': { patch: { tags: ['Practice'], summary: 'Save selected options and review flags', responses: { '200': { description: 'Saved' } } } },
    '/practice/{id}/submit': { post: { tags: ['Practice'], summary: 'Submit practice test for server-side grading', responses: { '200': { description: 'Graded' } } } },
    '/practice/{id}/result': { get: { tags: ['Practice'], summary: 'Get graded practice result and explanations', responses: { '200': { description: 'OK' } } } },
    '/practice/{id}/retake': { post: { tags: ['Practice'], summary: 'Retake test', responses: { '201': { description: 'Created' } } } },

    '/exams': {
      post: { tags: ['Exams'], summary: 'Create a custom mock examination', responses: { '201': { description: 'Created' } } },
      get: { tags: ['Exams'], summary: 'List mock examinations', responses: { '200': { description: 'OK' } } },
    },
    '/exams/{id}/start': { post: { tags: ['Exams'], summary: 'Start timed mock examination attempt', responses: { '201': { description: 'Started' } } } },
    '/exams/{id}/submit': { post: { tags: ['Exams'], summary: 'Submit mock examination with negative marking & expiry checks', responses: { '200': { description: 'Graded' } } } },
    '/exams/{id}/result': { get: { tags: ['Exams'], summary: 'Get mock exam performance report & history', responses: { '200': { description: 'OK' } } } },

    '/results': { get: { tags: ['Results'], summary: 'List all completed test & exam results', responses: { '200': { description: 'OK' } } } },
    '/results/{id}': { get: { tags: ['Results'], summary: 'Get single detailed test result', responses: { '200': { description: 'OK' } } } },

    '/downloads': {
      get: { tags: ['Downloads'], summary: 'List exported PDF and DOCX records', responses: { '200': { description: 'OK' } } },
      post: { tags: ['Downloads'], summary: 'Generate PDF or DOCX export stored in private Supabase Storage', responses: { '201': { description: 'Created' } } },
    },
    '/downloads/pdf': { post: { tags: ['Downloads'], summary: 'Generate custom PDF export with signed download URL', responses: { '201': { description: 'Created' } } } },
    '/downloads/docx': { post: { tags: ['Downloads'], summary: 'Generate editable DOCX export with signed download URL', responses: { '201': { description: 'Created' } } } },
    '/downloads/{id}/url': { get: { tags: ['Downloads'], summary: 'Get fresh temporary signed URL', responses: { '200': { description: 'OK' } } } },

    '/analytics/overview': { get: { tags: ['Analytics'], summary: 'Overall KPIs, trends, subject/chapter accuracy & recommendations', responses: { '200': { description: 'OK' } } } },
    '/analytics/performance': { get: { tags: ['Analytics'], summary: 'Performance timelines & chapter breakdowns', responses: { '200': { description: 'OK' } } } },
    '/analytics/weak-topics': { get: { tags: ['Analytics'], summary: 'Weak topics & remediation recommendations', responses: { '200': { description: 'OK' } } } },

    '/ai-tools/study-notes': { post: { tags: ['AI Tools'], summary: 'Generate AI study notes from PDFs', responses: { '201': { description: 'Created' } } } },
    '/ai-tools/flashcards': { post: { tags: ['AI Tools'], summary: 'Generate active-recall flashcards', responses: { '201': { description: 'Created' } } } },
    '/ai-tools/study-assistant': { post: { tags: ['AI Tools'], summary: 'Document-grounded AI study tutor chat', responses: { '200': { description: 'OK' } } } },
  },
};
