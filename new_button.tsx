                                                            <button
                                                            onClick={() => {
                                                                if (isQuantityInvalid) return;
                                                                // Guard against rapid clicks on same material (500ms debounce)
                                                                const now = Date.now();
                                                                const lastValidate = lastValidateTime;
                                                                if (now - lastValidate < 500) return;
                                                                if (validatingMaterialsRef.current.has(material.id)) return;
                                                                validatingMaterialsRef.current.add(material.id);
                                                                setLastValidateTime(now);
                                                                onUpdateMaterialDetails(order.id, material.id, { isValidated: !isValidated });
                                                                setTimeout(() => validatingMaterialsRef.current.delete(material.id), 1000);
                                                            }}
                                                            disabled={(!isEditMode && (timerStatus !== '\''running'\'' || isWrongUser || !canOperateTimer || order.status === '\''finished'\'' || order.status === '\''delivered'\'')) || isQuantityInvalid || validatingMaterialsRef.current.has(material.id)}
                                                            className={`flex items-center justify-center gap-2 px-4 py-3 sm:gap-1 sm:px-3 sm:py-1.5 rounded-lg text-sm sm:text-xs font-bold uppercase transition-all shadow-sm no-print min-w-[100px] sm:min-w-0 ${isValidated ? '\''bg-orange-100 text-orange-700 border border-orange-200 hover:bg-orange-200'\'' : (isQuantityInvalid ? '\''bg-red-600 text-white border border-red-700 cursor-not-allowed opacity-100 shadow-none'\'' : '\''bg-green-600 text-white hover:bg-green-700'\'')} disabled:opacity-40 disabled:cursor-not-allowed disabled:grayscale-[0.5]`}
                                                        >
                                                                {isValidated ? <><Edit3 className="h-5 w-5 sm:h-3 sm:w-3" /><span>Corriger</span></> : isQuantityInvalid ? <><AlertTriangle className="h-5 w-5 sm:h-3 sm:w-3" /><span>Surplus</span></> : <><CheckCircle2 className="h-5 w-5 sm:h-3 sm:w-3" /><span>Valider</span></>}
                                                            </button>
