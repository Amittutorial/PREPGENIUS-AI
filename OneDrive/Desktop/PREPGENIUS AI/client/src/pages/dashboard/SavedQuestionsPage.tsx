import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Bookmark, Trash2, CheckCircle2, StickyNote, Save } from 'lucide-react';
import { api, getApiErrorMessage } from '../../lib/api';
import type { SavedQuestionRecord } from '../../types';
import { GlassCard } from '../../components/ui/GlassCard';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { EmptyState } from '../../components/ui/EmptyState';
import { useToast } from '../../context/ToastContext';

export const SavedQuestionsPage: React.FC = () => {
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState('');

  const { data: saved = [] } = useQuery<SavedQuestionRecord[]>({
    queryKey: ['saved-questions'],
    queryFn: async () => {
      const res = await api.get<{ savedQuestions: SavedQuestionRecord[] }>('/saved-questions');
      return res.data.savedQuestions;
    },
  });

  const handleSaveNote = async (id: string) => {
    try {
      await api.patch(`/saved-questions/${id}`, { notes: noteDraft });
      setEditingNoteId(null);
      await queryClient.invalidateQueries({ queryKey: ['saved-questions'] });
      showToast({ kind: 'success', title: 'Revision note saved' });
    } catch (err) {
      showToast({ kind: 'error', title: 'Save failed', message: getApiErrorMessage(err) });
    }
  };

  const handleRemove = async (id: string) => {
    try {
      await api.delete(`/saved-questions/${id}`);
      await queryClient.invalidateQueries({ queryKey: ['saved-questions'] });
      showToast({ kind: 'info', title: 'Removed from saved questions' });
    } catch (err) {
      showToast({ kind: 'error', title: 'Remove failed', message: getApiErrorMessage(err) });
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold" style={{ color: 'var(--text-primary)' }}>
          Saved Questions
        </h1>
        <p className="text-sm mt-0.5" style={{ color: 'var(--text-secondary)' }}>
          Your personal question vault with explanations, source page references, and study notes.
        </p>
      </div>

      {saved.length === 0 ? (
        <EmptyState
          icon={<Bookmark className="w-6 h-6" />}
          title="No saved questions yet"
          description="Bookmark challenging or high-yield questions from the MCQ Generator or Practice Review screen."
        />
      ) : (
        <div className="space-y-3">
          {saved.map((rec) => {
            const q = rec.questionId;
            return (
              <GlassCard key={rec._id} className="space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone="purple">{q.difficulty}</Badge>
                    <Badge tone="blue">{q.chapter}</Badge>
                    <span className="text-xs font-mono-num" style={{ color: 'var(--text-muted)' }}>
                      {q.sourceDocumentName}
                      {q.pageReference ? ` (p. ${q.pageReference})` : ''}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Button
                      size="sm"
                      variant="ghost"
                      leftIcon={<StickyNote className="w-3.5 h-3.5" />}
                      onClick={() => {
                        setEditingNoteId(rec._id);
                        setNoteDraft(rec.notes || '');
                      }}
                    >
                      Note
                    </Button>
                    <button
                      onClick={() => handleRemove(rec._id)}
                      className="p-2 rounded-xl glass-subtle hover:bg-rose-500/15 text-rose-400 cursor-pointer"
                      aria-label="Remove saved question"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <p className="text-sm font-medium" style={{ color: 'var(--text-primary)' }}>
                  {q.question}
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {q.options.map((opt, idx) => {
                    const isCorrect = idx === q.correctAnswerIndex;
                    return (
                      <div
                        key={idx}
                        className={`px-3 py-2 rounded-xl text-xs border flex items-center justify-between ${
                          isCorrect ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-200' : 'glass-subtle'
                        }`}
                        style={isCorrect ? undefined : { color: 'var(--text-secondary)' }}
                      >
                        <span>
                          <strong className="font-mono-num mr-1.5">{String.fromCharCode(65 + idx)}.</strong>
                          {opt}
                        </span>
                        {isCorrect && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />}
                      </div>
                    );
                  })}
                </div>

                <div className="p-3 rounded-xl glass-subtle text-xs" style={{ color: 'var(--text-secondary)' }}>
                  <strong style={{ color: 'var(--text-primary)' }}>Explanation:</strong> {q.explanation}
                </div>

                {editingNoteId === rec._id ? (
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      value={noteDraft}
                      onChange={(e) => setNoteDraft(e.target.value)}
                      placeholder="Write a personal memory cue or formula note..."
                      className="flex-1 h-10 px-3 rounded-xl text-xs border bg-transparent"
                      style={{ borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
                    />
                    <Button size="sm" leftIcon={<Save className="w-3.5 h-3.5" />} onClick={() => handleSaveNote(rec._id)}>
                      Save Note
                    </Button>
                  </div>
                ) : (
                  rec.notes && (
                    <div className="text-xs px-3 py-2 rounded-xl bg-amber-500/10 border border-amber-400/25 text-amber-200">
                      Note: {rec.notes}
                    </div>
                  )
                )}
              </GlassCard>
            );
          })}
        </div>
      )}
    </div>
  );
};
