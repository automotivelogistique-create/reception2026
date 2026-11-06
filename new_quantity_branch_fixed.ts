                    if (isQuantityChange) {
                      // SAFEGUARD: Ensure no materials are lost during update
                      const originalMaterialsCount = order.materials?.length ?? 0;
                      // Reset shortage-related flags for this material
                      updatedMat.isShortageResolved = false;
                      updatedMat.shortageStatus = 'pending';
                      updatedMat.abandonedQuantity = 0;
                      updatedMat.abandonmentHistory = [];

                      const updatedOrder = {
                        ...order,
                        materials: order.materials.map(m => m.id === mId ? updatedMat : m),
                        status: 'pending' as const,
                        timer: {
                          ...order.timer,
                          status: 'paused' as const,
                          lastStartTime: undefined
                        }
                      };
                      // SAFEGUARD: Verify materials count preserved
                      if (updatedOrder.materials.length < originalMaterialsCount) {
                        console.error('[SAFEGUARD] Material loss detected in quantity change update:', {
                          orderId: order.id,
                          originalCount: originalMaterialsCount,
                          newCount: updatedOrder.materials.length
                        });
                      }
                      saveOrderToBackend(updatedOrder);
                      return updatedOrder;
                    }