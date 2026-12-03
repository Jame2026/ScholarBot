package ai

import (
	"context"
	"fmt"
)

// VectorRetriever implements Retriever over pgvector. It embeds the query and
// searches lesson_chunks filtered by the student's grade and subject, which is
// what keeps answers inside the right curriculum.
type VectorRetriever struct {
	repo     Repository
	embedder Embedder
}

// NewVectorRetriever builds the retriever.
func NewVectorRetriever(repo Repository, embedder Embedder) *VectorRetriever {
	return &VectorRetriever{repo: repo, embedder: embedder}
}

// Search embeds the query and returns the closest published lesson chunks.
func (r *VectorRetriever) Search(ctx context.Context, query string, filter RetrievalFilter) ([]RetrievalHit, error) {
	if r.embedder == nil {
		return nil, nil
	}
	vectors, err := r.embedder.Embed(ctx, []string{query})
	if err != nil {
		return nil, err
	}
	if len(vectors) == 0 || len(vectors[0]) == 0 {
		return nil, fmt.Errorf("ai: embedder returned no vector for the query")
	}
	return r.repo.SearchChunks(ctx, vectors[0], filter)
}
