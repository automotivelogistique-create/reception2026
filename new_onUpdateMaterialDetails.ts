                onUpdateMaterialDetails={(oId, mId, u) => {
                  setOrders(prev => prev.map(order => {
                    if (order.id !== oId) return order;
                    const mat = order.materials.find(m => m.id === mId);
                    if (!mat) return order;

                    const isQuantityChange = u.quantity !== undefined && u.quantity !== mat.quantity;

                    const updatedMat = { ...mat, ...u };

                    // SAFEGUARD: Ensure no materials are lost during update
                    const originalMaterialsCount = order.materials?.length ?? 0;

                    if (isQuantityChange) {
                      // Reset shortage-related flags for this material
                      updatedMat.isShortageResolved = false;
                      updatedMat.shortageStatus = "pending";
                      updatedMat.abandonedQuantity = 0;
                      updatedMat.abandonmentHistory = [];

                      const updatedOrder = {
                        ...order,
                        materials: order.materials.map(m => m.id === mId ? updatedMat : m),
                        status: "pending" as const,
                        timer: {
                          ...order.timer,
                          status: "paused" as const,
                          lastStartTime: undefined
                        }
                      };
                      // SAFEGUARD: Verify materials count preserved
                      if (updatedOrder.materials.length < originalMaterialsCount) {
                        console.error("[SAFEGUARD] Material loss detected in quantity change update:", {
                          orderId: order.id,
                          originalCount: originalMaterialsCount,
                          newCount: updatedOrder.materials.length
                        });
                      }
                      saveOrderToBackend(updatedOrder);
                      return updatedOrder;
                    } else {
                      const updated = {
                        ...order,
                        materials: order.materials.map(m => m.id === mId ? updatedMat : m)
                      };
                      // SAFEGUARD: Verify materials count preserved
                      if (updated.materials.length < originalMaterialsCount) {
                        console.error("[SAFEGUARD] Material loss detected in validation toggle:", {
                          orderId: order.id,
                          originalCount: originalMaterialsCount,
                          newCount: updated.materials.length
                        });
                      }
                      saveOrderToBackend(updated);
                      return updated;
                    }
                  }));
                }}
