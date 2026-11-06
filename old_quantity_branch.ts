                      if (isQuantityChange) {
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
                        saveOrderToBackend(updatedOrder);
                        return updatedOrder;
                      }