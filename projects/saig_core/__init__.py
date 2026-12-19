"""Small conversational kernel for independent apps."""
from .memory import Store, Conflict
from .scenes import Scene, examples

__all__ = ["Agent", "Conflict", "Flash", "Scene", "Store", "examples"]


def __getattr__(name):
    # The embedded local pass uses only the standard library.
    if name == "Agent":
        from .engine import Agent
        return Agent
    if name == "Flash":
        from .model import Flash
        return Flash
    raise AttributeError(name)
