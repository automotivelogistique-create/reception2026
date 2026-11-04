    events.addEventListener("orders", (e) => {
      if (!mountedRef.current) return;
      try {
        const data = JSON.parse(e.data);
        setLastEventTs(Date.now());
        if (data && data.orders) {
          setOrders(prevOrders => {
            const backendIds = new Set(data.orders.map((o) => o.id));
            const backendOrders = data.orders.map((newOrder) => {
              const localOrder = prevOrders.find((o) => o.id === newOrder.id);
              if (!localOrder) return newOrder;

              // SMART MERGE: Préserver référence si pas de changement significatif
              const hasSignificantChange =
                localOrder.status !== newOrder.status ||
                localOrder.assignedToUserId !== newOrder.assignedToUserId ||
                localOrder.isBlocked !== newOrder.isBlocked ||
                // Timer : seulement si changement significatif (>1s)
                Math.abs((localOrder.timer?.seconds || 0) - (newOrder.timer?.seconds || 0)) > 1 ||
                // Materials : comparer pickedQuantity et isValidated
                localOrder.materials.length !== newOrder.materials.length ||
                newOrder.materials.some((mat, i) =>
                  mat.pickedQuantity !== localOrder.materials[i]?.pickedQuantity ||
                  mat.isValidated !== localOrder.materials[i]?.isValidated
                );

              if (!hasSignificantChange) return localOrder; // Préserver référence !

              // Merge intelligent existant pour timer...
              const cu = currentUserRef.current;
              const isCurrentUserOperating = cu && localOrder.assignedToUserId === cu.id;
              const isLocallyActive = localOrder.timer && (localOrder.timer.status === "running" || localOrder.timer.status === "paused");
              if (isCurrentUserOperating && isLocallyActive) return { ...newOrder, timer: localOrder.timer };
              if (isCurrentUserOperating && localOrder.assignedToUserId !== newOrder.assignedToUserId) {
                return { ...newOrder, assignedToUserId: localOrder.assignedToUserId };
              }
              return newOrder;
            });
            const localPendingOrders = prevOrders.filter((o) => !backendIds.has(o.id));
            return [...backendOrders, ...localPendingOrders];
          });
        }
        if (data && data.settings) setGlobalSettings((prev) => ({ ...prev, ...data.settings }));
        if (data && data.users) setUsers(data.users);
        if (data && data.messages) setMessages(data.messages);
      } catch (err) { console.warn("SSE parse error:", err); }
    });
