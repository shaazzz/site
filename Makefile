RAWPOSTS=${wildcard raw/*.md}
POSTS=${patsubst raw/%.md,docs/blog/post/%.md,${RAWPOSTS}}
FIRSTPAGE=docs/index.md
ARCHIVEPAGE=docs/archive.md
ARCHIVEFILE=archive.yml
RESULTSDIR=docs/results
RESULTSDATA=data/results

all: ${POSTS} ${FIRSTPAGE} ${ARCHIVEPAGE} results
	@echo done!

serve: all
	mkdocs serve

clean:
	rm -rf docs/blog/ docs/archive.md ${RESULTSDIR}

.PHONY: all serve clean results

results:
	python -m scripts results -s ${RESULTSDATA} -d ${RESULTSDIR}

docs/blog/post/%.md: raw/%.md scripts/style.py
	@mkdir -p $(@D)
	python -m scripts style -l $< -d $@

${FIRSTPAGE}: ${POSTS} scripts/pagemaker.py
	@mkdir -p $(@D)
	python -m scripts page-maker

${ARCHIVEPAGE}: ${ARCHIVEFILE} scripts/archive.sh scripts/generate_table.py
	@mkdir -p $(@D)
	bash ./scripts/archive.sh $< > $@
