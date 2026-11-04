    // Save ignored materials to backend whenever they change
  useEffect(() => {
    if (!saveIgnoredRef.current) {
      saveIgnoredRef.current = true;
      return;
    }
    const timer = setTimeout(() => {
      // Use generation counter to track which save is in progress
      const currentGeneration = ++saveGenerationRef.current;
      isSavingIgnoredRef.current = true;
      fetch(`${apiBaseUrlRef.current}/ignored-materials`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(ignoredMaterials)
      }).finally(() => {
        // Only reset if no newer save has started
        if (saveGenerationRef.current === currentGeneration) {
          setTimeout(() => { isSavingIgnoredRef.current = false; }, 5000);
        }
      }).catch(e => console.error("Erreur sauvegarde exclusions", e));
    }, 2000);
    return () => clearTimeout(timer);
  }, [ignoredMaterials]);
