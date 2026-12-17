.PHONY: setup dev start test build clean-runtime

setup:
	./scripts/setup.sh

dev:
	./scripts/dev.sh

start:
	./scripts/start.sh

build:
	npm --prefix frontend run build

test:
	.venv/bin/python -m pytest -q backend/tests
	npm --prefix frontend run build

# Removes local user data only after an explicit make command.
clean-runtime:
	rm -rf data
