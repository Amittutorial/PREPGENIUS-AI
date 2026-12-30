import { getDbClient } from '../config/supabase.js';
import type { AttemptAnswerSnapshot } from './exam/exam.service.js';

export async function buildUserAnalytics(userId: string, accessToken?: string) {
  const db = getDbClient(accessToken);

  const [
    docsCountRes,
    analyzedDocsCountRes,
    questionsCountRes,
    recentDocsRes,
    completedAttemptsRes,
  ] = await Promise.all([
    db.from('documents').select('id', { count: 'exact', head: true }).eq('user_id', userId),
    db
      .from('documents')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userId)
      .eq('analysis_status', 'completed'),
    db.from('questions').select('id', { count: 'exact', head: true }).eq('user_id', userId),
    db
      .from('documents')
      .select(
        'id,title,subject,page_count,extraction_status,analysis_status,extraction_mode,page_coverage,created_at'
      )
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(5),
    db
      .from('exam_attempts')
      .select('*')
      .eq('user_id', userId)
      .in('status', ['completed', 'expired'])
      .order('completed_at', { ascending: false }),
  ]);

  const totalDocuments = docsCountRes.count ?? 0;
  const analyzedDocuments = analyzedDocsCountRes.count ?? 0;
  const generatedQuestions = questionsCountRes.count ?? 0;
  const recentDocuments = recentDocsRes.data || [];
  const completedAttempts = completedAttemptsRes.data || [];

  const completedTests = completedAttempts.length;
  const averageScore =
    completedTests > 0
      ? Math.round(
          (completedAttempts.reduce((acc, a) => acc + Number(a.percentage || 0), 0) /
            completedTests) *
            10
        ) / 10
      : 0;
  const highestScore =
    completedTests > 0
      ? Math.max(...completedAttempts.map((a) => Number(a.percentage || 0)))
      : 0;

  let totalQuestionsAttempted = 0;
  let totalCorrect = 0;

  const subjectMap = new Map<
    string,
    { attempts: number; pctSum: number; correct: number; total: number }
  >();
  const chapterMap = new Map<string, { total: number; correct: number }>();
  const topicMap = new Map<
    string,
    { chapter: string; total: number; incorrect: number; correct: number }
  >();
  const timelineMap = new Map<string, { tests: number; questions: number; pctSum: number }>();

  for (const attempt of completedAttempts) {
    totalCorrect += Number(attempt.correct_count || 0);
    totalQuestionsAttempted += Number(attempt.total_questions || 0);

    const subj = String(attempt.subject || 'General');
    const sEntry = subjectMap.get(subj) || { attempts: 0, pctSum: 0, correct: 0, total: 0 };
    sEntry.attempts++;
    sEntry.pctSum += Number(attempt.percentage || 0);
    sEntry.correct += Number(attempt.correct_count || 0);
    sEntry.total += Number(attempt.total_questions || 0);
    subjectMap.set(subj, sEntry);

    const dateStr = new Date(attempt.completed_at || attempt.created_at).toISOString().slice(0, 10);
    const tEntry = timelineMap.get(dateStr) || { tests: 0, questions: 0, pctSum: 0 };
    tEntry.tests++;
    tEntry.questions += Number(attempt.total_questions || 0);
    tEntry.pctSum += Number(attempt.percentage || 0);
    timelineMap.set(dateStr, tEntry);

    const answers = (attempt.answers as AttemptAnswerSnapshot[]) || [];
    for (const ans of answers) {
      const ch = ans.questionSnapshot?.chapter || 'General';
      const tp = ans.questionSnapshot?.topic || ch;

      const chEntry = chapterMap.get(ch) || { total: 0, correct: 0 };
      chEntry.total++;
      if (ans.isCorrect) chEntry.correct++;
      chapterMap.set(ch, chEntry);

      const tpKey = `${tp}::${ch}`;
      const tpEntry = topicMap.get(tpKey) || { chapter: ch, total: 0, incorrect: 0, correct: 0 };
      tpEntry.total++;
      if (ans.isCorrect) tpEntry.correct++;
      else tpEntry.incorrect++;
      topicMap.set(tpKey, tpEntry);
    }
  }

  const accuracy =
    totalQuestionsAttempted > 0
      ? Math.round((totalCorrect / totalQuestionsAttempted) * 1000) / 10
      : 0;

  const subjectPerformance = Array.from(subjectMap.entries()).map(([subject, s]) => ({
    subject,
    attempts: s.attempts,
    avgScore: Math.round((s.pctSum / s.attempts) * 10) / 10,
    accuracy: s.total > 0 ? Math.round((s.correct / s.total) * 1000) / 10 : 0,
  }));

  const chapterPerformance = Array.from(chapterMap.entries())
    .map(([chapter, c]) => ({
      chapter,
      total: c.total,
      correct: c.correct,
      accuracy: c.total > 0 ? Math.round((c.correct / c.total) * 1000) / 10 : 0,
    }))
    .sort((a, b) => a.accuracy - b.accuracy);

  const weakTopics = Array.from(topicMap.entries())
    .map(([key, t]) => {
      const topic = key.split('::')[0];
      return {
        topic,
        chapter: t.chapter,
        total: t.total,
        incorrect: t.incorrect,
        accuracy: t.total > 0 ? Math.round((t.correct / t.total) * 1000) / 10 : 0,
      };
    })
    .filter((w) => w.incorrect > 0)
    .sort((a, b) => a.accuracy - b.accuracy || b.incorrect - a.incorrect)
    .slice(0, 8);

  const activityTimeline = Array.from(timelineMap.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .slice(-14)
    .map(([date, info]) => ({
      date,
      tests: info.tests,
      questions: info.questions,
      avgScore: Math.round((info.pctSum / info.tests) * 10) / 10,
    }));

  const recommendations: Array<{
    title: string;
    description: string;
    actionLabel: string;
    actionRoute: string;
  }> = [];

  if (totalDocuments === 0) {
    recommendations.push({
      title: 'Upload your first study PDF',
      description: 'Upload textbooks, lecture notes, or scanned pages to unlock AI analysis and MCQ generation.',
      actionLabel: 'Upload PDFs',
      actionRoute: '/dashboard/documents',
    });
  } else if (analyzedDocuments < totalDocuments) {
    recommendations.push({
      title: 'Analyze pending documents',
      description: `${totalDocuments - analyzedDocuments} uploaded PDF(s) have not been analyzed yet.`,
      actionLabel: 'Run AI Analysis',
      actionRoute: '/dashboard/analysis',
    });
  }

  if (analyzedDocuments > 0 && generatedQuestions === 0) {
    recommendations.push({
      title: 'Generate your first MCQ set',
      description: 'Create targeted MCQs from your analyzed chapters and high-priority topics.',
      actionLabel: 'Generate MCQs',
      actionRoute: '/dashboard/mcq-generator',
    });
  }

  if (weakTopics.length > 0) {
    const weakest = weakTopics[0];
    recommendations.push({
      title: `Revise weak topic: ${weakest.topic}`,
      description: `Accuracy is ${weakest.accuracy}% (${weakest.incorrect} missed in ${weakest.chapter}). Review notes or retake targeted questions.`,
      actionLabel: 'Open Smart Revision',
      actionRoute: '/dashboard/ai-tools?tool=smart_revision',
    });
  } else if (generatedQuestions > 0 && completedTests === 0) {
    recommendations.push({
      title: 'Take your first practice test',
      description: `You have ${generatedQuestions} generated MCQs ready to practice.`,
      actionLabel: 'Start Practice',
      actionRoute: '/dashboard/practice',
    });
  }

  return {
    stats: {
      totalDocuments,
      analyzedDocuments,
      generatedQuestions,
      completedTests,
      averageScore,
      highestScore: Math.round(highestScore * 10) / 10,
      accuracy,
    },
    recentDocuments,
    recentAttempts: completedAttempts.slice(0, 5),
    activityTimeline,
    subjectPerformance,
    chapterPerformance,
    weakTopics,
    recommendations,
  };
}
