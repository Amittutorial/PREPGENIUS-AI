import { Types } from 'mongoose';
import { StudyDocument } from '../models/Document.js';
import { Question } from '../models/Question.js';
import { ExamAttempt } from '../models/ExamAttempt.js';

export async function getUserAnalyticsOverview(userId: string) {
  const uid = new Types.ObjectId(userId);

  const [
    totalDocuments,
    analyzedDocuments,
    generatedQuestions,
    recentDocuments,
    completedAttempts,
  ] = await Promise.all([
    StudyDocument.countDocuments({ userId: uid }),
    StudyDocument.countDocuments({ userId: uid, analysisStatus: 'completed' }),
    Question.countDocuments({ userId: uid }),
    StudyDocument.find({ userId: uid }).sort({ createdAt: -1 }).limit(5),
    ExamAttempt.find({ userId: uid, status: 'completed' }).sort({ completedAt: -1, createdAt: -1 }),
  ]);

  const completedTests = completedAttempts.length;
  const avgScore =
    completedTests > 0
      ? Math.round(
          (completedAttempts.reduce((acc, a) => acc + (a.percentage || 0), 0) / completedTests) * 10
        ) / 10
      : 0;
  const highestScore =
    completedTests > 0 ? Math.max(...completedAttempts.map((a) => a.percentage || 0)) : 0;

  let totalAnsweredOrReviewed = 0;
  let totalCorrect = 0;

  const subjectMap = new Map<string, { attempts: number; totalPct: number; correct: number; total: number }>();
  const chapterMap = new Map<string, { total: number; correct: number }>();
  const topicMap = new Map<string, { chapter: string; total: number; incorrect: number; correct: number }>();
  const timelineMap = new Map<string, { tests: number; questions: number; pctSum: number }>();

  for (const attempt of completedAttempts) {
    totalCorrect += attempt.correctCount || 0;
    totalAnsweredOrReviewed += attempt.totalQuestions || 0;

    const subj = attempt.subject || 'General';
    const subjEntry = subjectMap.get(subj) || { attempts: 0, totalPct: 0, correct: 0, total: 0 };
    subjEntry.attempts += 1;
    subjEntry.totalPct += attempt.percentage || 0;
    subjEntry.correct += attempt.correctCount || 0;
    subjEntry.total += attempt.totalQuestions || 0;
    subjectMap.set(subj, subjEntry);

    const dateStr = new Date(attempt.completedAt || attempt.createdAt).toISOString().slice(0, 10);
    const tl = timelineMap.get(dateStr) || { tests: 0, questions: 0, pctSum: 0 };
    tl.tests += 1;
    tl.questions += attempt.totalQuestions || 0;
    tl.pctSum += attempt.percentage || 0;
    timelineMap.set(dateStr, tl);

    for (const ans of attempt.answers) {
      const ch = ans.questionSnapshot?.chapter || 'General';
      const tp = ans.questionSnapshot?.topic || ch;

      const chEntry = chapterMap.get(ch) || { total: 0, correct: 0 };
      chEntry.total += 1;
      if (ans.isCorrect) chEntry.correct += 1;
      chapterMap.set(ch, chEntry);

      const tpKey = `${tp}::${ch}`;
      const tpEntry = topicMap.get(tpKey) || { chapter: ch, total: 0, incorrect: 0, correct: 0 };
      tpEntry.total += 1;
      if (ans.isCorrect) tpEntry.correct += 1;
      else tpEntry.incorrect += 1;
      topicMap.set(tpKey, tpEntry);
    }
  }

  const accuracy =
    totalAnsweredOrReviewed > 0
      ? Math.round((totalCorrect / totalAnsweredOrReviewed) * 1000) / 10
      : 0;

  const subjectPerformance = Array.from(subjectMap.entries()).map(([subject, s]) => ({
    subject,
    attempts: s.attempts,
    avgScore: Math.round((s.totalPct / s.attempts) * 10) / 10,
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
      const acc = t.total > 0 ? Math.round((t.correct / t.total) * 1000) / 10 : 0;
      return {
        topic,
        chapter: t.chapter,
        total: t.total,
        incorrect: t.incorrect,
        accuracy: acc,
      };
    })
    .filter((t) => t.incorrect > 0)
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

  // Real data-driven recommendations (never fabricated!)
  const recommendations: Array<{
    title: string;
    description: string;
    actionLabel: string;
    actionRoute: string;
  }> = [];

  if (totalDocuments === 0) {
    recommendations.push({
      title: 'Upload your first study PDF',
      description: 'Start by uploading textbooks, lecture slides, or scanned notes to unlock Gemini analysis.',
      actionLabel: 'Upload PDFs',
      actionRoute: '/dashboard/documents',
    });
  } else if (analyzedDocuments < totalDocuments) {
    recommendations.push({
      title: 'Analyze pending PDF documents',
      description: `${totalDocuments - analyzedDocuments} uploaded document(s) have not been analyzed yet.`,
      actionLabel: 'Run AI Analysis',
      actionRoute: '/dashboard/analysis',
    });
  }

  if (analyzedDocuments > 0 && generatedQuestions === 0) {
    recommendations.push({
      title: 'Generate your first MCQ set',
      description: 'Your analyzed chapters and important topics are ready for tailored MCQ generation.',
      actionLabel: 'Generate MCQs',
      actionRoute: '/dashboard/mcq-generator',
    });
  }

  if (weakTopics.length > 0) {
    const weakest = weakTopics[0];
    recommendations.push({
      title: `Revise weak topic: ${weakest.topic}`,
      description: `Accuracy is currently ${weakest.accuracy}% (${weakest.incorrect} missed in ${weakest.chapter}). Launch Smart Revision to strengthen recall.`,
      actionLabel: 'Open Smart Revision',
      actionRoute: '/dashboard/ai-tools?tool=smart_revision',
    });
  } else if (generatedQuestions > 0 && completedTests === 0) {
    recommendations.push({
      title: 'Attempt your first practice quiz',
      description: `You have ${generatedQuestions} generated MCQs waiting. Start a timed practice test to build analytics.`,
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
      averageScore: avgScore,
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
