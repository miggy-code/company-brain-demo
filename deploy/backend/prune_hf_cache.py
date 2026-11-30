"""Keep only the pinned revisions' files in the image's Hugging Face cache.

Loading BGE-M3 at its pinned revision (which ships `pytorch_model.bin` only) also makes
transformers fetch `model.safetensors` from the repo's safetensors-conversion PR, another
commit. Offline, at run time, only the pinned revision resolves, so that 2.27 GB is never read
but would be pulled on every cold start. This deletes every snapshot that is not a pinned
revision, then every blob no remaining snapshot points to.
"""

import shutil
import sys
from pathlib import Path

from brain.ingest.embedding import BgeM3Embedder
from brain.search.rerank import BgeReranker, LightReranker

PINNED = {BgeM3Embedder.revision, BgeReranker.revision, LightReranker.revision}


def prune(hub: Path) -> int:
    freed = 0
    for model in hub.glob("models--*"):
        for snapshot in (model / "snapshots").iterdir():
            if snapshot.name not in PINNED:
                shutil.rmtree(snapshot)
        refs = model / "refs"
        if refs.exists():
            shutil.rmtree(refs)
    used = {link.resolve() for link in hub.glob("models--*/snapshots/*/**/*") if link.is_symlink()}
    for blob in hub.rglob("*"):
        stored = blob.is_file() and not blob.is_symlink() and "blobs" in blob.parts
        if stored and blob.resolve() not in used:
            freed += blob.stat().st_size
            blob.unlink()
    return freed


if __name__ == "__main__":
    hub = Path(sys.argv[1])
    print(f"pruned {prune(hub) / 1e9:.2f} GB from {hub}")
