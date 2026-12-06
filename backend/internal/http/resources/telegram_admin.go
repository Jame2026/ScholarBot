package resources

import (
	"strconv"

	"github.com/Jame2026/ScholarBot/internal/modules/telegram"
)

// ChannelPostResource is the staff view of a scheduled channel post.
type ChannelPostResource struct {
	ID          string  `json:"id"`
	Kind        string  `json:"kind"`
	BodyKm      string  `json:"body_km"`
	Status      string  `json:"status"`
	ScheduledAt string  `json:"scheduled_at"`
	SentAt      *string `json:"sent_at"`
	CreatedAt   string  `json:"created_at"`
}

// ToChannelPostResources shapes a page of channel posts.
func ToChannelPostResources(posts []telegram.ChannelPost) []ChannelPostResource {
	out := make([]ChannelPostResource, 0, len(posts))
	for i := range posts {
		out = append(out, ChannelPostResource{
			ID:          strconv.FormatInt(posts[i].ID, 10),
			Kind:        posts[i].Kind,
			BodyKm:      posts[i].BodyKm,
			Status:      posts[i].Status,
			ScheduledAt: formatTime(posts[i].ScheduledAt),
			SentAt:      formatTimePtr(posts[i].SentAt),
			CreatedAt:   formatTime(posts[i].CreatedAt),
		})
	}
	return out
}
