// Command account creates or updates a password login (email and/or phone).
//
//	ACCOUNT_PASSWORD=... go run ./cmd/account -phone 0882446786 -email owner@example.com -role owner
//
// Without ACCOUNT_PASSWORD the password is read from the first line of stdin, so
// it stays out of the shell history. -user attaches the login to an existing
// user instead of creating one.
package main

import (
	"bufio"
	"context"
	"errors"
	"flag"
	"fmt"
	"log/slog"
	"os"
	"strings"

	"github.com/Jame2026/ScholarBot/internal/modules/identity"
	"github.com/Jame2026/ScholarBot/internal/platform/clock"
	"github.com/Jame2026/ScholarBot/internal/platform/config"
	"github.com/Jame2026/ScholarBot/internal/platform/db"
	"github.com/Jame2026/ScholarBot/internal/platform/idgen"
)

func main() {
	var account identity.Account
	flag.StringVar(&account.Phone, "phone", "", "phone number, e.g. 0882446786")
	flag.StringVar(&account.Email, "email", "", "email address")
	flag.StringVar(&account.Name, "name", "", "display name for a new user")
	flag.StringVar(&account.Role, "role", "", "extra role on top of student: support|content_editor|admin|owner (optional)")
	flag.StringVar(&account.UserPublicID, "user", "", "public id of an existing user (optional)")
	flag.Parse()

	if err := run(account); err != nil {
		slog.Error("account: fatal", slog.String("error", err.Error()))
		os.Exit(1)
	}
}

func run(account identity.Account) error {
	password, err := readPassword()
	if err != nil {
		return err
	}
	account.Password = password

	cfg, err := config.Load()
	if err != nil {
		return err
	}
	ctx := context.Background()
	gdb, err := db.Open(ctx, cfg.DB.DSN(), db.Options{MaxOpenConns: 2, MaxIdleConns: 1, LogLevel: "warn"})
	if err != nil {
		return err
	}
	defer func() { _ = db.Close(gdb) }()

	users := identity.NewUserRepository(gdb)
	roles := identity.NewRoleRepository(gdb)
	ids := idgen.New()
	sessions := identity.NewService(users, identity.NewTelegramAccountRepository(gdb), identity.NewTokenRepository(gdb),
		roles, ids, clock.System(), nil, cfg.Security.SessionTTL)
	auth := identity.NewPasswordAuth(identity.NewCredentialRepository(gdb), users, roles, sessions, ids)

	user, err := auth.Provision(ctx, account)
	if err != nil {
		return err
	}
	slog.Warn("account: password login provisioned", slog.String("user_public_id", user.PublicID), slog.String("role", account.Role))
	fmt.Printf("login ready: user %s (%s), extra role %q\n", user.PublicID, user.DisplayName, account.Role)
	return nil
}

func readPassword() (string, error) {
	if password := os.Getenv("ACCOUNT_PASSWORD"); password != "" {
		return password, nil
	}
	line, err := bufio.NewReader(os.Stdin).ReadString('\n')
	// PowerShell prefixes piped text with a UTF-8 byte order mark.
	password := strings.TrimPrefix(strings.TrimRight(line, string([]rune{'\r', '\n'})), string(rune(0xFEFF)))
	if password == "" {
		if err != nil {
			return "", fmt.Errorf("account: read password from stdin: %w", err)
		}
		return "", errors.New("account: set ACCOUNT_PASSWORD or pipe the password on stdin")
	}
	return password, nil
}
