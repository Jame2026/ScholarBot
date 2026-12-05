package ai

import (
	"context"

	"github.com/Jame2026/ScholarBot/internal/support/khmer"
)

// LessonSectionInput is the slice of a lesson section the embedding pipeline
// needs. The ai module defines its own input type so it never imports the
// catalog module: the wiring layer adapts one to the other, which is how
// modules talk across boundaries (ARCHITECTURE.md §6).
type LessonSectionInput struct {
	SectionID int64
	BodyKm    string
}

// LessonContent is one lesson ready to be chunked and embedded.
type LessonContent struct {
	LessonID  int64
	Title     string
	GradeID   int64
	SubjectID int64
	Sections  []LessonSectionInput
}

// LessonSource loads lesson content for embedding. The catalog module implements
// it through an adapter in the wiring layer.
type LessonSource interface {
	LoadLessonForEmbedding(ctx context.Context, lessonID int64) (*LessonContent, error)
}

// EmbedLesson chunks a lesson's sections and stores their vectors.
//
// Chunking happens here rather than in ingestion because the rules are
// retrieval concerns (section boundaries, overlap, token budget), and because a
// re-embed after a model change must not require re-ingesting the source
// documents. Deleting the lesson's previous chunks before inserting is what
// keeps removed sections from continuing to ground answers.
func (s *service) EmbedLesson(ctx context.Context, lessonID int64) (int, error) {
	if s.embedder == nil || s.lessons == nil {
		return 0, ErrEmbeddingDisabled
	}
	if lessonID <= 0 {
		return 0, ErrEmptyQuestion
	}

	content, err := s.lessons.LoadLessonForEmbedding(ctx, lessonID)
	if err != nil {
		return 0, err
	}
	if content == nil || len(content.Sections) == 0 {
		return 0, nil
	}

	type draft struct {
		sectionID int64
		text      string
		tokens    int
	}
	drafts := make([]draft, 0, len(content.Sections))
	for _, section := range content.Sections {
		for _, piece := range khmer.Chunk(section.BodyKm, 400, 60) {
			drafts = append(drafts, draft{
				sectionID: section.SectionID,
				text:      piece,
				tokens:    khmer.EstimateTokens(piece),
			})
		}
	}
	if len(drafts) == 0 {
		return 0, nil
	}

	texts := make([]string, 0, len(drafts))
	for _, item := range drafts {
		texts = append(texts, item.text)
	}
	vectors, err := s.embedder.Embed(ctx, texts)
	if err != nil {
		return 0, err
	}
	if len(vectors) != len(drafts) {
		return 0, ErrProviderUnavailable
	}

	chunks := make([]LessonChunk, 0, len(drafts))
	for i, item := range drafts {
		sectionID := item.sectionID
		chunks = append(chunks, LessonChunk{
			LessonID:        content.LessonID,
			LessonSectionID: &sectionID,
			GradeID:         content.GradeID,
			SubjectID:       content.SubjectID,
			ChunkIndex:      i,
			TextKm:          item.text,
			TokenCount:      item.tokens,
			Embedding:       vectors[i],
			EmbeddingModel:  s.embedder.Model(),
			ContentHash:     contentHash(item.text),
		})
	}

	if err := s.repo.DeleteChunksForLesson(ctx, lessonID); err != nil {
		return 0, err
	}
	if err := s.repo.UpsertChunks(ctx, chunks); err != nil {
		return 0, err
	}
	return len(chunks), nil
}

// contentHash is a stable per-chunk fingerprint. It uses the grapheme count and
// text so an unchanged section keeps the same hash across re-embeds.
func contentHash(text string) string {
	return itoa(int64(khmer.CountGraphemes(text))) + ":" + text
}

// itoa formats an int64 without importing strconv into the hot path twice.
func itoa(v int64) string {
	if v == 0 {
		return "0"
	}
	var buf [20]byte
	i := len(buf)
	negative := v < 0
	if negative {
		v = -v
	}
	for v > 0 {
		i--
		buf[i] = byte('0' + v%10)
		v /= 10
	}
	if negative {
		i--
		buf[i] = '-'
	}
	return string(buf[i:])
}
