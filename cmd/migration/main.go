// Command migration applies or previews the embedded PostgreSQL migrations.
package main

import (
	"context"
	"flag"
	"log"
	"os"
	"os/signal"

	"github.com/evrone/go-clean-template/config"
	"github.com/evrone/go-clean-template/internal/repo/persistent/migration"
)

func main() {
	dryRun := flag.Bool("dry-run", false, "print pending migration SQL without modifying the database")

	flag.Parse()

	if flag.NArg() != 0 {
		const usageError = 2

		flag.Usage()
		os.Exit(usageError)
	}

	if err := run(*dryRun); err != nil {
		log.Fatal(err)
	}
}

func run(dryRun bool) error {
	url, err := config.MigrationURL()
	if err != nil {
		return err
	}

	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt)
	defer stop()

	if dryRun {
		return migration.DryRun(ctx, url, os.Stdout)
	}

	version, err := migration.Up(ctx, url)
	if err != nil {
		return err
	}

	log.Printf("Database schema is at version %d", version)

	return nil
}
