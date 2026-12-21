// Command migration applies the embedded PostgreSQL schema migrations and exits.
package main

import (
	"context"
	"log"
	"os"
	"os/signal"

	"github.com/evrone/go-clean-template/config"
	"github.com/evrone/go-clean-template/internal/repo/persistent/migration"
)

func main() {
	url, err := config.MigrationURL()
	if err != nil {
		log.Fatal(err)
	}

	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt)
	version, err := migration.Up(ctx, url)

	stop()

	if err != nil {
		log.Fatal(err)
	}

	log.Printf("Database schema is at version %d", version)
}
