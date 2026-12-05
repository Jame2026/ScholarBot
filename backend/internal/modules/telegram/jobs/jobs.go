// Package jobs registers the telegram module's background handlers: channel
// membership sync and scheduled broadcast posts.
package jobs

import (
	"context"
	"fmt"
	"log/slog"

	"github.com/Jame2026/ScholarBot/internal/modules/telegram"
	"github.com/Jame2026/ScholarBot/internal/platform/queue"
)

// PostPayload identifies the scheduled post to send.
type PostPayload struct {
	PostID int64 `json:"post_id"`
}

// ChannelHandler runs the channel sync and post-dispatch jobs.
type ChannelHandler struct {
	Telegram telegram.Service
	Logger   *slog.Logger
}

// Register binds the telegram jobs to the queue.
func (h ChannelHandler) Register(q queue.Queue) error {
	if err := q.Register(queue.JobChannelSync, h.HandleSync); err != nil {
		return fmt.Errorf("telegram jobs: register channel sync: %w", err)
	}
	if err := q.Register(queue.JobChannelPostDispatch, h.HandlePost); err != nil {
		return fmt.Errorf("telegram jobs: register post dispatch: %w", err)
	}
	return nil
}

// HandleSync reconciles subscribers-only membership with entitlements.
func (h ChannelHandler) HandleSync(ctx context.Context, _ queue.Job) error {
	removed, err := h.Telegram.SyncChannelMembers(ctx)
	if err != nil {
		return err
	}
	if h.Logger != nil && removed > 0 {
		h.Logger.InfoContext(ctx, "telegram jobs: removed lapsed channel members",
			slog.Int("count", removed))
	}
	return nil
}

// HandlePost sends one scheduled broadcast post.
func (h ChannelHandler) HandlePost(ctx context.Context, job queue.Job) error {
	var payload PostPayload
	if err := job.Decode(&payload); err != nil {
		return err
	}
	if payload.PostID == 0 {
		return fmt.Errorf("telegram jobs: post job has no post_id")
	}
	return h.Telegram.DispatchChannelPost(ctx, payload.PostID)
}
