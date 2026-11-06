                      // SAFEGUARD: Ensure no materials are lost during update
                      const originalMaterialsCount = order.materials?.length ?? 0;
                      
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